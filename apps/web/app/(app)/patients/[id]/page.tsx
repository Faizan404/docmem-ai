import { Suspense } from "react";
import { PatientView } from "./view";

// The view reads the route id on the client; Suspense lets the shell prerender.
export default function Page() {
  return (
    <Suspense fallback={null}>
      <PatientView />
    </Suspense>
  );
}
