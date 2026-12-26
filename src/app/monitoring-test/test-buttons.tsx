"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { throwInServerAction } from "./actions";

export function TestButtons() {
  const [label, setLabel] = useState("");
  const [broken, setBroken] = useState(false);
  const [answer, setAnswer] = useState("");
  if (broken) throw new Error(`Sentry test error: page component ${label}`);

  const call = async (kind: string) => {
    const res = await fetch(`/api/monitoring-test?kind=${kind}&label=${encodeURIComponent(label)}`);
    setAnswer(`${kind}: HTTP ${res.status}`);
  };
  return (
    <div className="mt-8 flex flex-col items-start gap-3">
      <label className="text-sm">
        Label (letters, to find the error again)
        <input value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} className="mt-1 block w-full rounded-md border border-line px-3 py-2" />
      </label>
      <Button
        onClick={() => {
          throw new Error(`Sentry test error: button click ${label}`);
        }}
      >
        Browser: button click
      </Button>
      <Button onClick={() => void Promise.reject(new Error(`Sentry test error: unhandled promise ${label}`))}>Browser: unhandled promise</Button>
      <Button onClick={() => setBroken(true)}>Browser: error screen</Button>
      <Button onClick={() => void call("route")}>Server: route handler</Button>
      <Button onClick={() => void call("handled")}>Server: handled failure</Button>
      <Button onClick={() => void call("database")}>Server: database error</Button>
      <Button onClick={() => void call("private")}>Server: error full of made-up private data</Button>
      <Button onClick={() => void throwInServerAction(label).catch(() => setAnswer("server action: failed as intended"))}>Server: server action</Button>
      <Button asChild>
        {/* a full page load, so the server renders the page and throws */}
        <a href={`/monitoring-test?throw=page&label=${encodeURIComponent(label)}`}>Server: page</a>
      </Button>
      <p aria-live="polite" className="text-sm text-text-muted">
        {answer}
      </p>
    </div>
  );
}
