"""Only aggregate inputs. Day-two estimates predict exact D7 absence."""
from collections import defaultdict
from datetime import date, timedelta
from statistics import median
from math import sqrt

VERSION = "d2-groups-v1"


def iso(day):
    return str(date(1970, 1, 1) + timedelta(days=day))


def total(rows, field):
    return sum(r.get(field) or 0 for r in rows)


def features(row):
    # A cohort's observed D1 rate, never an individual's future return.
    return row["path"], int(5 * row["d1"] / row["n"]) if row["d1"] < row["n"] else 4


def backtest(rows):
    days = defaultdict(list)
    for row in rows:
        if row["path"] != "unknown" and row["observed"] > row["day"] + 7:
            days[row["day"]].append(row)
    history = sorted(days)
    losses = [0.0] * 3
    calibration = defaultdict(lambda: [0, 0, 0])
    dates, n = [], 0
    for day in history[-28:]:
        # At the start of day two the D1 window is closed.
        prior = [d for d in history if d + 7 < day + 2]
        train = [r for d in prior for r in days[d]]
        if len(prior) < 7 or total(train, "n") < 100:
            continue
        base = 1 - total(train, "d7") / total(train, "n")
        groups = defaultdict(lambda: [0, 0])
        for r in train:
            for k in (r["path"], features(r)):
                groups[k][0] += r["n"] - r["d7"]
                groups[k][1] += r["n"]
        dates.append(iso(day))
        for r in days[day]:
            misses, size = groups[r["path"]]
            segment = (misses + 30 * base) / (size + 30)
            misses, size = groups[features(r)]
            risk = (misses + 50 * segment) / (size + 50)
            observed = r["n"] - r["d7"]
            n += r["n"]
            for i, p in enumerate((base, segment, risk)):
                losses[i] += observed * (1 - p)**2 + r["d7"] * p**2
            bucket = calibration[min(9, int(risk * 10))]
            bucket[0] += risk * r["n"]
            bucket[1] += observed
            bucket[2] += r["n"]
    if n < 100 or len(dates) < 3:
        return None
    return dict(version=VERSION, start=dates[0], end=dates[-1], dates=len(dates), players=n,
                scores=[round(x/n, 6) for x in losses],
                calibration=[dict(predicted=round(p/k, 4), actual=round(y/k, 4), n=k)
                             for _, (p, y, k) in sorted(calibration.items()) if k >= 30])


def trends(rows):
    daily = defaultdict(list)
    for r in rows:
        if r["observed"] > r["day"]:
            daily[r["day"]].append(r)
    result = []
    for name in ("earned", "spent", "buyers"):
        history = []
        smooth = None
        for day, sample in sorted(daily.items()):
            n = total(sample, "measured")
            if n < 30:
                continue
            x = total(sample, name) / n
            smooth = x if smooth is None else .3*x + .7*smooth
            if len(history) >= 7:
                prev = history[-14:]
                center = median(prev)
                mad = median(abs(y-center) for y in prev)
                noise = sqrt(center*(1-center)/n) if name == "buyers" else .05*center
                scale = max(1.4826*mad, noise, .01 if name == "buyers" else 1)
                score = (x-center)/scale
                result.append(dict(day=iso(day), metric=name, n=n, value=round(x, 4),
                                   baseline=round(center, 4), ewma=round(smooth, 4),
                                   score=round(score, 2), flagged=abs(score) >= 3.5))
            history.append(x)
    return sorted(result, key=lambda r:r["day"], reverse=True)[:84]


GUIDE = {
    "Return risk": "Churn is approximated by absence on UTC day seven. Completed first sessions are grouped by attacks. Missing exits can bias results.",
    "Retention": "D1 and D7 retention count exact day returns by first observed build. Later versions count as returns. Incomplete dates are excluded.",
    "Frequency": "Week one sessions include reconnects on the first seven UTC days. Each player is capped at eight joins.",
    "Economy": "Coin sources and sinks count logged credits and debits on first session exits. Upgrade conversion is the fraction buying an upgrade.",
    "Time spent": "First session duration excludes missing exits. Activity windows classify up to fifteen seconds after a city or laboratory action.",
    "Experiments": "An equal split check can reveal missing exposures. Compare D7 with a Newcombe interval and check guardrail metrics before interpreting lift.",
    "Model validation": "Lower Brier scores mean better probability estimates. Calibration compares predicted and observed absence rates on held out dates.",
}


def evidence(rows, notes, report, changes):
    docs = list(GUIDE.items())
    builds = defaultdict(list)
    for r in rows:
        builds[r["build"]].append(r)
    for build in sorted(builds, key=lambda b:int(b[1:]), reverse=True)[:20]:
        sample = builds[build]
        for age in (1, 7):
            ready = [r for r in sample if r["observed"] > r["day"] + age]
            n = total(ready, "n")
            if n:
                hits = total(ready, "d"+str(age))
                span = [r["day"] for r in ready]
                docs.append((f"{build} D{age} retention",
                             f"{hits} of {n} returned ({hits/n:.1%}). Entry dates {iso(min(span))} through {iso(max(span))} UTC."))
        n = total(sample, "measured")
        if n:
            net = total(sample, "earned") - total(sample, "spent")
            docs.append((build+" economy", f"{n} measured exits. Net coins {net}. Upgrade buyers {total(sample,'buyers')}."))
        done = [r for r in sample if r["path"] != "unknown"]
        n = total(done, "n")
        if n:
            docs.append((build+" engagement", f"{n} first exits. Mean session {total(done,'seconds')/n:.1f} seconds. Repeat attackers {sum(r['n'] for r in done if r['path']=='repeat')}."))
    docs.extend((note["build"]+" release note", note["text"]) for note in notes)
    if report:
        docs.append(("Backtest", f"Day two Brier scores for overall, attack path and path with D1 rate: {report['scores']} over {report['players']} observations."))
    for item in [c for c in changes if c["flagged"]][:6]:
        docs.append((item["day"]+" economy anomaly", f"{item['metric']} per exit {item['value']} versus prior median {item['baseline']} across {item['n']} exits."))
    return docs
