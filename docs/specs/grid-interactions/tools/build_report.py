#!/usr/bin/env python3
"""Build the evidence report for one slice of the grid interaction spec.

Deterministic: the output depends only on the input files. No clock, no network,
no randomness, standard library only. Run it twice and the files are identical.

    python3 tools/build_report.py formula-pointing

Inputs  (relative to docs/specs/grid-interactions/)
    rules/<slice>.jsonl              the rules (given / when / then)
    evidence/runs/session.json       environment of the observation session
    evidence/runs/<rule-id>/rN.json  one log per run, with rN-before.png / rN-after.png
    analysis/<slice>.analysis.json   optional, written by a model; shown separately

Outputs
    reports/<slice>.matrix.html      layout A: one row per case
    reports/<slice>.cards.html       layout B: one card per case
    reports/<slice>.triage.html      layout C: exceptions first

Every verdict on the page is computed here from the logs. The analysis file is
copied into its own section and never influences a verdict.
"""
import base64
import html
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MIN_GAP_MS = 30  # an input sent sooner than this after the first keystroke is a known harness artefact

e = html.escape


# ---------------------------------------------------------------- loading

def load(slice_name):
    with open(os.path.join(ROOT, "rules", slice_name + ".jsonl")) as f:
        rules = [json.loads(line) for line in f if line.strip()]
    runs_dir = os.path.join(ROOT, "evidence", "runs")
    session = {}
    p = os.path.join(runs_dir, "session.json")
    if os.path.exists(p):
        with open(p) as f:
            session = json.load(f)
    cases = []
    for rule in rules:
        d = os.path.join(runs_dir, rule["id"])
        if not os.path.isdir(d):
            continue
        runs = []
        for name in sorted(os.listdir(d)):
            if re.fullmatch(r"r\d+\.json", name):
                with open(os.path.join(d, name)) as f:
                    run = json.load(f)
                run["_dir"] = d
                run["_file"] = os.path.relpath(os.path.join(d, name), ROOT)
                runs.append(run)
        runs.sort(key=lambda r: r["run"])
        if runs:
            cases.append({"rule": rule, "runs": runs})
    analysis = None
    p = os.path.join(ROOT, "analysis", slice_name + ".analysis.json")
    if os.path.exists(p):
        with open(p) as f:
            analysis = json.load(f)
    return rules, session, cases, analysis


# ---------------------------------------------------------------- checks

def observed(snap, field):
    """Map a rule field onto what the page reader recorded. None = cannot be checked."""
    if field == "active":
        return snap["nameBox"]
    if field == "editor":
        return snap["editor"].rstrip("\n")
    if field == "caret":
        return snap["caret"]
    if field == "pointed":
        return ",".join(snap["underlined"])
    if field == "pointing":
        return bool(snap["underlined"])
    return None


def parse_events(run):
    out = []
    for line in run["events"]:
        m = re.fullmatch(r"\+(\d+) (\S+) ?(.*)", line)
        out.append({"dt": int(m.group(1)), "type": m.group(2), "detail": m.group(3)})
    return out


def check_run(rule, run):
    given, then = rule["given"], rule["then"]
    pre = []
    for label, want, got in [
        ("active cell before typing", given["active"], run["ready"]["nameBox"]),
        ("editor text before input", given["editor"], run["before"]["editor"].rstrip("\n")),
        ("caret before input", given["caret"], run["before"]["caret"]),
    ]:
        pre.append({"label": label, "want": want, "got": got, "ok": want == got})
    post = []
    for field in then:
        got = observed(run["after"], field)
        if got is None:
            post.append({"label": "then." + field, "want": then[field], "got": "", "ok": None})
        else:
            post.append({"label": "then." + field, "want": then[field], "got": got, "ok": then[field] == got})
    ev = parse_events(run)
    downs = [x for x in ev if x["type"] == "keydown"]
    n_typed = len(given["editor"])
    gap = downs[n_typed]["dt"] - downs[0]["dt"] if len(downs) > n_typed else None
    notes = []
    if gap is not None and gap < MIN_GAP_MS:
        notes.append("input arrived %d ms after the first keystroke (under %d ms)" % (gap, MIN_GAP_MS))
    if any("UNTRUSTED" in x["detail"] for x in ev):
        notes.append("untrusted events in the log")
    if run["after"]["editor"].rstrip("\n") != run["after"]["formulaBar"]:
        notes.append("formula bar differs from the in-cell editor")
    if not all(c["ok"] for c in pre):
        verdict = "INVALID"
    elif all(c["ok"] is not False for c in post):
        verdict = "PASS"
    else:
        verdict = "FAIL"
    return {"pre": pre, "post": post, "gap": gap, "notes": notes, "verdict": verdict, "events": ev}


def check_case(case):
    rule = case["rule"]
    results = [check_run(rule, r) for r in case["runs"]]
    valid = [(r, c) for r, c in zip(case["runs"], results) if c["verdict"] != "INVALID"]
    sig = {json.dumps(r["after"], sort_keys=True) for r, _ in valid}
    agree = len(sig) <= 1
    if len(valid) < 2:
        status = "INSUFFICIENT"
    elif any(c["verdict"] == "FAIL" for _, c in valid):
        status = "MISMATCH"
    elif not agree:
        status = "UNSTABLE"
    else:
        status = "CONFIRMED"
    exceptions = [c for c in results if c["verdict"] != "PASS" or c["notes"]]
    return {"results": results, "status": status, "agree": agree, "valid": len(valid),
            "has_exception": bool(exceptions) or status != "CONFIRMED"}


# ---------------------------------------------------------------- html pieces

CSS = """
:root{--bg:#fbfbfa;--fg:#1c1c1a;--mute:#6b6b66;--line:#dcdcd6;--panel:#fff;--ok:#1a6b3c;--okbg:#e4f3ea;
--bad:#a12020;--badbg:#fbe6e4;--warn:#7a5200;--warnbg:#fbf0d2;--ai:#4a3aa0;--aibg:#efecfb;--mono:ui-monospace,Menlo,Consolas,monospace}
@media(prefers-color-scheme:dark){:root{--bg:#161615;--fg:#e9e9e4;--mute:#9a9a93;--line:#34342f;--panel:#1f1f1d;--ok:#7fd6a0;--okbg:#17321f;
--bad:#ff9d94;--badbg:#3a1a18;--warn:#f0c869;--warnbg:#3a2e10;--ai:#b9adff;--aibg:#241f42}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.5 system-ui,-apple-system,Segoe UI,sans-serif}
main{max-width:1180px;margin:0 auto;padding:28px 20px 60px}h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:32px 0 10px}
h3{font-size:14px;margin:0}.sub{color:var(--mute);margin:0 0 18px}code,.mono{font-family:var(--mono);font-size:12.5px}
.chip{display:inline-block;padding:1px 8px;border-radius:10px;font-size:11.5px;font-weight:600;letter-spacing:.02em;white-space:nowrap}
.PASS,.CONFIRMED{background:var(--okbg);color:var(--ok)}.FAIL,.MISMATCH,.UNSTABLE{background:var(--badbg);color:var(--bad)}
.INVALID,.INSUFFICIENT,.note{background:var(--warnbg);color:var(--warn)}
.stats{display:flex;gap:10px;flex-wrap:wrap;margin:0 0 8px}.stat{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:8px 14px;min-width:110px}
.stat b{display:block;font-size:20px}.stat span{color:var(--mute);font-size:12px}
table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:6px 10px;border-bottom:1px solid var(--line);vertical-align:top}
th{font-size:12px;color:var(--mute);font-weight:600}.wrap{background:var(--panel);border:1px solid var(--line);border-radius:8px;overflow-x:auto}
details{border-top:1px solid var(--line)}details:first-child{border-top:0}summary{cursor:pointer;padding:8px 12px;list-style-position:inside}
.card{background:var(--panel);border:1px solid var(--line);border-radius:8px;margin:0 0 16px;overflow:hidden}
.card>header{padding:10px 14px;border-bottom:1px solid var(--line);display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.gwt{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:0;border-bottom:1px solid var(--line)}
.gwt div{padding:8px 14px;border-right:1px solid var(--line)}.gwt div:last-child{border-right:0}.gwt label{display:block;font-size:11px;color:var(--mute);text-transform:uppercase;letter-spacing:.05em}
.run{overflow-x:auto;padding:12px 14px;border-top:1px solid var(--line)}.run:first-of-type{border-top:0}.runhead{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:8px}
.shots{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:8px 0}.shots figure{margin:0}.shots img{width:100%;height:auto;border:1px solid var(--line);border-radius:4px;display:block;background:#fff}
.shots figcaption{font-size:11.5px;color:var(--mute);margin-top:2px}
.checks td,.checks th{padding:3px 8px;font-size:12.5px}.checks{width:auto;margin:6px 0}
.tl{position:relative;height:38px;margin:10px 0 4px;border-bottom:1px solid var(--line)}
.tl i{position:absolute;bottom:0;width:1px;height:10px;background:var(--mute)}.tl b{position:absolute;bottom:12px;font:11px var(--mono);transform:translateX(-50%);white-space:nowrap;font-weight:400}
.tl .in{background:var(--fg);height:16px;width:2px}.tlcap{font-size:11.5px;color:var(--mute)}
pre{margin:0;padding:10px 12px;overflow:auto;font:12px/1.45 var(--mono);background:var(--bg);border-top:1px solid var(--line);max-height:320px}
.ai{border:1px dashed var(--ai);background:var(--aibg);border-radius:8px;padding:14px 16px;margin-top:10px}.ai h2{margin:0 0 4px;color:var(--ai)}
.ai .who{font-size:12px;color:var(--mute);margin:0 0 10px}.ai dt{font-family:var(--mono);font-size:12.5px;margin-top:8px}.ai dd{margin:2px 0 0}
.bar{display:flex;gap:16px;font-size:12.5px;color:var(--mute);flex-wrap:wrap;margin-bottom:6px}
.bad{color:var(--bad);font-weight:600}.muted{color:var(--mute)}
"""


def chip(v):
    return '<span class="chip %s">%s</span>' % (v, v)


def img(run, which):
    path = os.path.join(run["_dir"], run["screenshots"][which])
    with open(path, "rb") as f:
        b = base64.b64encode(f.read()).decode()
    return '<figure><img alt="%s screenshot, run %d" src="data:image/png;base64,%s"><figcaption>%s</figcaption></figure>' % (
        which, run["run"], b, e(which + " input: " + run["screenshots"][which]))


def fmt(v):
    return e(json.dumps(v, ensure_ascii=False)) if not isinstance(v, str) else e(v)


def checks_table(c):
    rows = []
    for group, items in (("precondition", c["pre"]), ("assertion", c["post"])):
        for it in items:
            if it["ok"] is None:
                mark, got = '<span class="muted">not checked</span>', '<span class="muted">not observable from the log</span>'
            else:
                mark = '<span class="chip PASS">ok</span>' if it["ok"] else '<span class="chip FAIL">differs</span>'
                got = "<code>%s</code>" % fmt(it["got"])
            rows.append("<tr><td>%s</td><td>%s</td><td><code>%s</code></td><td>%s</td><td>%s</td></tr>" % (
                group, e(it["label"]), fmt(it["want"]), got, mark))
    return '<table class="checks"><tr><th>kind</th><th>field</th><th>expected</th><th>observed</th><th></th></tr>%s</table>' % "".join(rows)


def timeline(c, n_typed):
    downs = [x for x in c["events"] if x["type"] == "keydown"]
    if not downs:
        return ""
    span = max(downs[-1]["dt"], 1)
    marks, last_left = [], -100.0
    for i, x in enumerate(downs):
        left = 2 + 96.0 * x["dt"] / span
        is_input = i >= n_typed
        marks.append('<i class="%s" style="left:%.2f%%"></i>' % ("in" if is_input else "", left))
        if is_input or left - last_left > 6:
            marks.append('<b style="left:%.2f%%">%s +%d</b>' % (left, e(x["detail"]), x["dt"]))
            last_left = left
    gap = "" if c["gap"] is None else "gap between first keystroke and input: %d ms" % c["gap"]
    return '<div class="tl">%s</div><div class="tlcap">keydown timeline (ms from first keystroke). %s</div>' % ("".join(marks), gap)


def run_block(rule, run, c, with_raw=True):
    notes = "".join(' <span class="chip note">%s</span>' % e(n) for n in c["notes"])
    raw = ""
    if with_raw:
        clean = {k: v for k, v in run.items() if not k.startswith("_")}
        raw = "<details><summary>Raw log <code>%s</code></summary><pre>%s</pre></details>" % (
            e(run["_file"]), e(json.dumps(clean, indent=2, ensure_ascii=False)))
    return ('<div class="run"><div class="runhead"><h3>Run %d</h3>%s<span class="muted mono">%s</span>%s</div>'
            '<div class="shots">%s%s</div>%s%s%s</div>') % (
        run["run"], chip(c["verdict"]), e(run["startedAt"]), notes, img(run, "before"), img(run, "after"),
        checks_table(c), timeline(c, len(rule["given"]["editor"])), raw)


def when_text(rule):
    parts = []
    for w in rule["when"]:
        mods = "+".join(m.capitalize() for m in ("mod", "ctrl", "alt", "shift", "meta") if w.get(m))
        if "key" in w:
            parts.append((mods + "+" if mods else "") + w["key"])
        elif "mouse" in w:
            parts.append((mods + "+" if mods else "") + w["mouse"] + " " + w["target"])
        else:
            parts.append('type "%s"' % w["type"])
    return ", ".join(parts)


def then_text(rule):
    return ", ".join("%s=%s" % (k, json.dumps(v, ensure_ascii=False)) for k, v in rule["then"].items())


def gwt(rule):
    g = rule["given"]
    return ('<div class="gwt"><div><label>Given</label>active <code>%s</code>, editor <code>%s</code>, caret %s</div>'
            '<div><label>When</label><code>%s</code></div><div><label>Then (rule)</label><code>%s</code></div></div>') % (
        e(g["active"]), e(g["editor"]), g["caret"], e(when_text(rule)), e(then_text(rule)))


def head(title, slice_name, layout, session, rules, cases, checked):
    n_runs = sum(len(c["runs"]) for c in cases)
    counts = {}
    for k in checked:
        counts[k["status"]] = counts.get(k["status"], 0) + 1
    verdicts = {}
    for k in checked:
        for r in k["results"]:
            verdicts[r["verdict"]] = verdicts.get(r["verdict"], 0) + 1
    stats = [("cases with evidence", "%d of %d rules" % (len(cases), len(rules))), ("runs", str(n_runs))]
    stats += [(s.lower() + " cases", str(counts[s])) for s in ("CONFIRMED", "MISMATCH", "UNSTABLE", "INSUFFICIENT") if s in counts]
    stats += [(s.lower() + " runs", str(verdicts[s])) for s in ("PASS", "FAIL", "INVALID") if s in verdicts]
    st = "".join('<div class="stat"><b>%s</b><span>%s</span></div>' % (e(v), e(k)) for k, v in stats)
    env = " · ".join(e(str(x)) for x in [session.get("target", ""), session.get("platform", ""), session.get("date", ""),
                                             "locale " + session.get("locale", "?"), session.get("userAgent", "")] if x)
    return ('<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            '<title>%s</title><style>%s</style></head><body><main><h1>%s</h1>'
            '<p class="sub">Slice <code>%s</code> · layout %s · generated by <code>tools/build_report.py</code> from the run logs. '
            'Everything above the AI analysis section is computed, not written.</p><div class="bar">%s</div><div class="stats">%s</div>') % (
        e(title), CSS, e(title), e(slice_name), e(layout), env, st)


def ai_section(analysis, case_ids):
    if not analysis:
        return ('<section class="ai"><h2>AI analysis</h2><p class="who">No analysis file found. '
                'This section is optional and never affects the verdicts above.</p></section></main></body></html>')
    items = "".join("<dt>%s</dt><dd>%s</dd>" % (e(k), e(v)) for k, v in sorted(analysis.get("cases", {}).items()) if k in case_ids)
    proposed = "".join("<li>%s</li>" % e(x) for x in analysis.get("proposedRules", []))
    return ('<section class="ai"><h2>AI analysis</h2><p class="who">Written by %s on %s. Basis: %s. '
            'This section is interpretation. It is kept in a separate file and does not change any verdict above.</p>'
            '<p>%s</p><dl>%s</dl>%s</section></main></body></html>') % (
        e(analysis.get("author", "?")), e(analysis.get("date", "?")), e(analysis.get("basis", "?")),
        e(analysis.get("overall", "")), items,
        ("<h3>Proposed generalisations</h3><ul>%s</ul>" % proposed) if proposed else "")


def legend():
    return ('<p class="muted" style="font-size:12.5px">Run verdicts: <b>PASS</b> every checkable <code>then</code> field matched · '
            '<b>FAIL</b> a field differed · <b>INVALID</b> the starting state was wrong, so the run says nothing about the rule. '
            'Case status: <b>CONFIRMED</b> at least two valid runs, all pass, identical end state · <b>MISMATCH</b> a valid run failed · '
            '<b>UNSTABLE</b> valid runs ended differently · <b>INSUFFICIENT</b> fewer than two valid runs.</p>')


# ---------------------------------------------------------------- layouts

def layout_matrix(cases, checked):
    """A: one row per case, one column per run. Built for scanning hundreds of cases."""
    cols = sorted({r["run"] for c in cases for r in c["runs"]})
    max_runs = len(cols)
    heads = "".join("<th>run %d</th>" % i for i in cols)
    rows = []
    for case, k in zip(cases, checked):
        rule = case["rule"]
        by_idx = {r["run"]: (r, c) for r, c in zip(case["runs"], k["results"])}
        cells = []
        for i in cols:
            if i in by_idx:
                r, c = by_idx[i]
                after = r["after"]["editor"].rstrip("\n")
                flag = ' <span class="chip note">!</span>' if c["notes"] else ""
                cells.append("<td>%s%s<br><code>%s</code></td>" % (chip(c["verdict"]), flag, e(after)))
            else:
                cells.append('<td class="muted">no run</td>')
        rows.append("<tr><td><code>%s</code></td><td><code>%s</code></td><td><code>%s</code></td><td><code>%s</code></td>%s<td>%s</td></tr>" % (
            e(rule["id"]), e(rule["given"]["editor"]), e(when_text(rule)), e(rule["then"].get("editor", "")), "".join(cells), chip(k["status"])))
        detail = "".join(run_block(rule, r, c) for r, c in zip(case["runs"], k["results"]))
        rows.append('<tr><td colspan="%d" style="padding:0"><details><summary>Evidence for %s: screenshots, checks, logs</summary>%s</details></td></tr>' % (
            5 + max_runs, e(rule["id"]), detail))
    return ('<h2>Matrix</h2>%s<div class="wrap"><table><tr><th>case</th><th>given editor</th><th>when</th><th>expected editor</th>%s<th>status</th></tr>%s</table></div>'
            % (legend(), heads, "".join(rows)))


def layout_cards(cases, checked):
    """B: one card per case with every run laid out in full. Built for reading the evidence."""
    out = ["<h2>Cases</h2>", legend()]
    for case, k in zip(cases, checked):
        rule = case["rule"]
        runs = "".join(run_block(rule, r, c) for r, c in zip(case["runs"], k["results"]))
        out.append('<article class="card"><header><h3><code>%s</code></h3>%s<span class="muted">%d valid runs · end states %s</span></header>%s%s</article>' % (
            e(rule["id"]), chip(k["status"]), k["valid"], "identical" if k["agree"] else '<span class="bad">differ</span>', gwt(rule), runs))
    return "".join(out)


def layout_triage(cases, checked):
    """C: exceptions first, in full; clean cases collapsed to one line each. Built for the reviewer."""
    exc, clean = [], []
    for case, k in zip(cases, checked):
        rule = case["rule"]
        flagged = [(r, c) for r, c in zip(case["runs"], k["results"]) if c["verdict"] != "PASS" or c["notes"]]
        if flagged or k["status"] != "CONFIRMED":
            why = []
            if k["status"] != "CONFIRMED":
                why.append("case status " + k["status"])
            why += ["run %d %s" % (r["run"], c["verdict"]) + ("" if not c["notes"] else " (" + "; ".join(c["notes"]) + ")") for r, c in flagged]
            body = "".join(run_block(rule, r, c) for r, c in flagged)
            others = [r["run"] for r, c in zip(case["runs"], k["results"]) if (r, c) not in flagged]
            tail = ('<div class="run muted">Other runs of this case passed without notes: %s.</div>' % ", ".join("run %d" % x for x in others)) if others else ""
            exc.append('<article class="card"><header><h3><code>%s</code></h3>%s<span class="bad">%s</span></header>%s%s%s</article>' % (
                e(rule["id"]), chip(k["status"]), e(" · ".join(why)), gwt(rule), body, tail))
        clean_runs = [(r, c) for r, c in zip(case["runs"], k["results"]) if c["verdict"] == "PASS" and not c["notes"]]
        if clean_runs and k["status"] == "CONFIRMED":
            detail = "".join(run_block(rule, r, c) for r, c in clean_runs)
            clean.append('<details><summary><code>%s</code> %s <code>%s</code> + <code>%s</code> → <code>%s</code> <span class="muted">(%d clean runs)</span></summary>%s</details>' % (
                e(rule["id"]), chip(k["status"]), e(rule["given"]["editor"]), e(when_text(rule)), e(rule["then"].get("editor", "")), len(clean_runs), detail))
    out = ["<h2>Exceptions (%d)</h2>" % len(exc), legend()]
    out.append("".join(exc) if exc else '<p class="muted">None. Every run passed with no notes.</p>')
    out.append("<h2>Confirmed without exceptions (%d)</h2>" % len(clean))
    out.append('<div class="wrap">%s</div>' % "".join(clean) if clean else '<p class="muted">None.</p>')
    return "".join(out)


LAYOUTS = [("matrix", "A: matrix", layout_matrix), ("cards", "B: case cards", layout_cards), ("triage", "C: exceptions first", layout_triage)]


def main():
    slice_name = sys.argv[1] if len(sys.argv) > 1 else "formula-pointing"
    rules, session, cases, analysis = load(slice_name)
    if not cases:
        sys.exit("no runs found under evidence/runs for slice " + slice_name)
    checked = [check_case(c) for c in cases]
    ids = {c["rule"]["id"] for c in cases}
    os.makedirs(os.path.join(ROOT, "reports"), exist_ok=True)
    for key, label, fn in LAYOUTS:
        page = head("Grid interaction evidence: " + slice_name, slice_name, label, session, rules, cases, checked)
        page += fn(cases, checked) + ai_section(analysis, ids)
        path = os.path.join(ROOT, "reports", "%s.%s.html" % (slice_name, key))
        with open(path, "w") as f:
            f.write(page)
        print("wrote", os.path.relpath(path, ROOT), len(page) // 1024, "KB")
    for case, k in zip(cases, checked):
        print(case["rule"]["id"], k["status"], [c["verdict"] for c in k["results"]])


if __name__ == "__main__":
    main()
