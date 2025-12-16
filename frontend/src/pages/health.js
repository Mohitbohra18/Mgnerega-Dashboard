import { useEffect, useState } from "react";
import { checkHealth } from "../api/api";

export default function Health() {
    const [status, setStatus] = useState("Checking...");

    useEffect(() => {
        checkHealth()
            .then(() => setStatus("Backend is healthy ✅"))
            .catch(() => setStatus("Backend not reachable ❌"));
    }, []);

    return <h2>{status}</h2>;
}
