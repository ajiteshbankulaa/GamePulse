"use client";
import { useState } from "react";
import { Review } from "../../workspace/Review";
import { Workspace } from "../../workspace/Workspace";

async function sample() {
  const observed = Math.floor(Date.now() / 86400000);
  const rows = [18, 17, 16].flatMap((v, i) =>
    Array.from({ length: 14 }, (_, k) => k).flatMap((offset) =>
      ["none", "one", "repeat"].flatMap((path, j) =>
        ["A", "B"].map((arm, a) => {
          const n = [15, 20, 15][j] * (2 + ((offset * 7 + i) % 5));
          const count = (percent: number) => Math.round((n * percent) / 100);
          const lift =
            [-5, 0, 8][j] + (a ? 2 : -2) + Math.round(2 * Math.sin(offset + i));
          return {
            build: "v" + v,
            day: observed - 7 - i * 14 - offset,
            observed,
            path,
            n,
            d1: count((i === 0 && offset === 2 ? 11 : [38, 34, 28][i]) + lift),
            d3: count([21, 22, 17][i] + lift),
            d7: count([12, 14, 10][i] + lift),
            d14: count([10, 11, 8][i] + lift),
            d30: count([8, 9, 7][i] + lift),
            seconds: n * (600 + j * 150 + i * 30),
            arm: "intro:" + arm,
            tracked: n,
            joins: n * (2 + j),
            rejoined: count(48 + j * 10),
            capped: count(3),
            measured: n,
            earned: n * (80 + j * 220),
            spent: n * (20 + j * 95),
            upgrades: count(12 + j * 40),
            buyers: count(10 + j * 26),
            city: n * j * 14,
            lab: n * (40 + i * 10),
            coins: n * j * 185,
            attacks: n * j,
          };
        }),
      ),
    ),
  );
  return {
    rows,
    records: [
      "Tornado",
      "Meteor",
      "Black Hole",
      "Storm",
      "Volcano",
      "Tsunami",
    ].map((kind, i) => ({
      kind,
      attacks: 860 - 139 * i,
      coins: (860 - 139 * i) * (184 + 21 * i),
      lots: [12, 9, 15, 7, 11, 10][i],
    })),
  };
}
export default function Preview() {
  const [explore, setExplore] = useState(false);
  return explore ? (
    <>
      <button onClick={() => setExplore(false)}>Back to release review</button>
      <Workspace demo />
    </>
  ) : (
    <Review project="preview" api={sample} explore={() => setExplore(true)} />
  );
}
