"""Planning estimates in USD, 30 days. No network calls or account access."""
from math import ceil
import csv
import sys

MONTH = 30 * 86400
LOADS = [(1, 8, 3), (5, 12, 5), (25, 20, 10)]


def relay(servers, players, rate, interval, free=True):
    per_server = players * rate * interval / 60
    splits = ceil(per_server / 100)
    uploads = int(servers * (MONTH // interval) * splits)
    avg_bytes = 200 + per_server * 240 / splits
    # Assume a single 20 s long poller. Three operations per upload plus a conservative
    # full month's worth of empty polls. Includes no retries or duplicate deliveries.
    queue = uploads * 3 + MONTH // 20
    allowance = 1_000_000 if free else 0
    gb_seconds = uploads * .125 * .1
    usd = (max(0, queue - allowance) * .40 / 1e6
           + max(0, uploads - allowance) * .20 / 1e6
           + max(0, gb_seconds - (400_000 if free else 0)) * .0000166667)
    return uploads, queue, avg_bytes, uploads * avg_bytes / 1e9, usd


def backup(gb, regions=1, years=1):
    # Seven daily dumps, one sanitized archive per month for N years.
    hot = (gb * 7 * .023 + 30 * .005 / 1000)
    archive = (gb * 12 * years * .00099 + .05 / 1000)
    copy = (regions - 1) * gb * 31 * .01
    return (hot + archive) * regions + copy


if __name__ == "__main__":
    w = csv.writer(sys.stdout,lineterminator="\n")
    w.writerow(["servers","seconds","uploads","queue_units","avg_bytes","monthly_GB",
                "request_compute_USD_with_allowance","request_compute_USD_no_allowance"])
    for load in LOADS:
        for interval in (60,10):
            n, q, size, gb, cost = relay(*load, interval)
            w.writerow([load[0],interval,n,q,round(size),round(gb,3),round(cost,4),
                        round(relay(*load,interval,False)[-1],4)])
    w.writerow([])
    w.writerow(["compressed_GB","one_region_12_archives","two_regions_12_archives",
                "one_region_60_archives","two_regions_60_archives"])
    for gb in (.1, 1, 5, 20):
        w.writerow([gb]+[round(backup(gb, regions, years),4) for years in (1,5) for regions in (1,2)])
