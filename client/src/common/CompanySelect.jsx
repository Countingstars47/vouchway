import { useEffect, useState } from "react";
import { apiRequest } from "../api.js";

// Company dropdown for referrer registration (active companies from the admin's list).
export default function CompanySelect({ id, value, onChange, invalid, describedBy }) {
  const [companies, setCompanies] = useState([]);
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    let active = true;
    apiRequest("/companies")
      .then((result) => {
        if (!active) return;
        setCompanies(Array.isArray(result?.companies) ? result.companies : []);
        setStatus("ready");
      })
      .catch(() => {
        if (active) setStatus("error");
      });
    return () => {
      active = false;
    };
  }, []);

  const placeholder =
    status === "loading"
      ? "Loading companies…"
      : status === "error"
        ? "Could not load companies"
        : companies.length === 0
          ? "No companies yet"
          : "Choose your company";

  return (
    <select
      id={id}
      className="text-input"
      value={value}
      onChange={onChange}
      disabled={status !== "ready" || companies.length === 0}
      aria-invalid={invalid}
      aria-describedby={describedBy}
      required
    >
      <option value="">{placeholder}</option>
      {companies.map((company) => (
        <option key={company._id} value={company._id}>
          {company.name}
        </option>
      ))}
    </select>
  );
}
