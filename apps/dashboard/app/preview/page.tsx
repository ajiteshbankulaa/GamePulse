"use client";
import { useState } from "react";
import { Review } from "../../workspace/Review";
import { Workspace } from "../../workspace/Workspace";

import { sample } from "./sample";

async function previewApi(path: string, method?: string, body?: unknown) {
  if (!path.endsWith("/ask")) return sample();
  const response = await fetch("/ask", {
    method: "POST",
    headers: { "X-GamePulse": "workspace", "Content-Type": "application/json" },
    body: JSON.stringify({
      preview: true,
      question: (body as { question: string }).question,
    }),
  });
  if (!response.ok) throw Error("Analyst unavailable");
  return response.json();
}
export default function Preview() {
  const [explore, setExplore] = useState(false);
  return explore ? (
    <>
      <button onClick={() => setExplore(false)}>Back to release review</button>
      <Workspace demo />
    </>
  ) : (
    <Review
      project="preview"
      api={previewApi}
      explore={() => setExplore(true)}
    />
  );
}
