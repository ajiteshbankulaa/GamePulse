"""Planning model, not a benchmark. Decimal storage units."""
from math import ceil

for servers, players, rate in [(1,8,3),(5,12,5),(25,20,10)]:
    for seconds in (10, 60):
        events = players * rate
        per_flush = ceil(events * seconds / 60 / 100)
        rpm = 60 / seconds * per_flush
        writes = servers * rpm * 1440
        avg = 200 + events * 240 / rpm
        mb = writes * avg / 1e6
        print(f"{servers=} {seconds=} {rpm=} write_requests={writes:.0f} "
              f"rows_written={writes*8:.0f} rows_read={writes*10+1440:.0f} "
              f"bytes={avg:.0f} MB_day={mb:.2f} runway_hours={400/mb*24:.1f} "
              f"capacity={'shed' if rpm>20 else 'fits'}")
