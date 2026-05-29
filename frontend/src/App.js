import React, { useEffect, useState } from "react";

import { metricDefinitions, serviceStatusLabels } from "./constants";
import {
  buildFocusItems,
  countClients,
  countServers,
  formatDateTime,
  getEnvironment,
  getEventLabel,
  getRiskStatus,
  isServerName,
  truncateText,
} from "./utils";
import { fetchSocData } from "./api";

function App() {
  const [payload, setPayload] = useState(null);
  const [fatalError, setFatalError] = useState("");
  const [notice, setNotice] = useState("");
  const [dataSource, setDataSource] = useState("Laster...");

  useEffect(() => {
    let cancelled = false;

    async function loadSummary() {
      try {
        const { data, source, live } = await fetchSocData();

        if (cancelled) return;

        setPayload(data);
        setFatalError("");

        if (source.kind === "backend" && live) {
          setDataSource("Live-data fra Windows-laben");
          setNotice("");
        } else if (source.kind === "backend") {
          setDataSource("Backend uten live-data");
          setNotice("Venter på ekte data fra Windows Server.");
        } else {
          setDataSource("Lokal eksempelfil");
          setNotice("Backend er ikke startet.");
        }
      } catch (err) {
        if (!cancelled) {
          setPayload(null);
          setFatalError(err.message);
        }
      }
    }

    loadSummary();
    const intervalId = window.setInterval(loadSummary, 15000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, []);

  if (fatalError) return <p>Feil: {fatalError}</p>;
  if (!payload) return <p>Laster...</p>;

  const environment = getEnvironment(payload);
  const liveData = environment.dataMode === "live";
  const risk = getRiskStatus(payload.alerts);

  const monitoredComputers = environment.monitoredComputers || [];
  const serverCount = countServers(monitoredComputers);
  const clientCount = countClients(monitoredComputers);

  const focusItems = buildFocusItems(payload, liveData);
  const events = (payload.recentEvents || []).slice(0, 8);
  const services = (payload.serverStatus || []).slice(0, 6);

  const displayDomain = liveData ? environment.domain : "Windows Server-lab";

  //  MINI GRAPH DATA
const securityTrend = [
  payload.metrics?.failedLogonsLastWindow || 0,
  payload.metrics?.defenderAlertsLastWindow || 0,
  payload.metrics?.gpoIssuesLastWindow || 0,
  payload.metrics?.serviceFailuresLastWindow || 0,
  Math.min(payload.metrics?.sysmonEventsLastWindow || 0, 10),
];


  // =====================
  // 🔐 SECURITY SCORE
  // =====================
  function calculateSecurityScore(metrics = {}) {
    let score = 100;

    score -= (metrics.failedLogonsLastWindow || 0) * 5;
    score -= (metrics.defenderAlertsLastWindow || 0) * 10;
    score -= (metrics.gpoIssuesLastWindow || 0) * 4;
    score -= (metrics.serviceFailuresLastWindow || 0) * 6;

    if (score < 0) score = 0;
    if (score > 100) score = 100;

    return Math.round(score);
  }

  function getSecurityLevel(score) {
    if (score >= 80) return { text: "Sikker", color: "ok" };
    if (score >= 50) return { text: "Middels risiko", color: "warning" };
    return { text: "Høy risiko", color: "danger" };
  }

  const securityScore = calculateSecurityScore(payload.metrics);
  const securityLevel = getSecurityLevel(securityScore);

  // =====================
  // 🚨 ALARM SYSTEM
  // =====================
  function getAlarm(payload) {
    const m = payload.metrics || {};

    if ((m.defenderAlertsLastWindow || 0) > 0) {
      return {
        type: "danger",
        text: "Defender alert oppdaget i systemet!",
      };
    }

    if ((m.failedLogonsLastWindow || 0) > 5) {
      return {
        type: "warning",
        text: "Mange mislykkede innlogginger!",
      };
    }

    return null;
  }

  const alarm = getAlarm(payload);

  return (
    <div className="page-shell">

      <header className="hero">
        <section className="hero-copy">
          <p className="eyebrow">Individuell oppgave i 2IT</p>
          <h1>SOC-dashboard for {displayDomain}</h1>
        </section>

        <aside className="hero-side">

          {/* 🔐 SECURITY SCORE */}
          <div className={`meta-card ${securityLevel.color}`}>
            <span className="meta-label">Security score</span>
            <strong>
              {securityScore} ({securityLevel.text})
            </strong>
          </div>

          <div className="meta-stack">
            <article className="meta-card">
              <span className="meta-label">Domene</span>
              <strong>{environment.domain}</strong>
            </article>

            <article className="meta-card">
              <span className="meta-label">Collector</span>
              <strong>{environment.collectorServer}</strong>
            </article>

            <article className="meta-card">
              <span className="meta-label">Sist oppdatert</span>
              <strong>{formatDateTime(payload.generatedAt)}</strong>
            </article>
          </div>
        </aside>
      </header>

      {/* 🚨 ALARM */}
      {alarm ? (
        <div className={`notice-banner ${alarm.type}`}>
          <strong>Alarm:</strong> {alarm.text}
        </div>
      ) : null}

      {notice ? (
        <section className="notice-banner">
          <strong>Merk:</strong> {notice}
        </section>
      ) : null}

      <section className="summary-grid">

        <section className="panel">
  <h2>Mini Security Graph</h2>

  <div style={{ display: "flex", alignItems: "flex-end", gap: "8px", height: "100px" }}>
    {securityTrend.map((value, i) => (
      <div
        key={i}
        style={{
          width: "20px",
          height: `${value * 8}px`,
          background: value > 5 ? "red" : value > 2 ? "orange" : "green",
          borderRadius: "4px"
        }}
      />
    ))}
  </div>

  <p style={{ fontSize: "12px", opacity: 0.7 }}>
    Viser aktivitet fra sikkerhetssystemet
  </p>
</section>


        <article className="summary-card">
          <span className="summary-label">Servere</span>
          <strong className="summary-value">{liveData ? serverCount : "—"}</strong>
        </article>

        <article className="summary-card">
          <span className="summary-label">Klienter</span>
          <strong className="summary-value">{liveData ? clientCount : "—"}</strong>
        </article>

        {/* 🔐 SCORE VISNING */}
        <article className="summary-card">
          <span className="summary-label">Security score</span>
          <strong className="summary-value">{securityScore}</strong>
        </article>

        <article className="summary-card">
          <span className="summary-label">Tjenester</span>
          <strong className="summary-value">{liveData ? services.length : "—"}</strong>
        </article>
      </section>

      <main className="dashboard-grid">

        <section className="panel panel-wide">
          <div className="panel-header">
            <div>
              <h2>{liveData ? "Hva skjer i laben nå?" : "Oppsettmodus"}</h2>
            </div>
            <span className={`status-pill ${risk.tone}`}>
              {liveData ? risk.label : "Ikke klar ennå"}
            </span>
          </div>

          <div className="metric-grid">
            {metricDefinitions.map(([key, label, description]) => (
              <article className="metric-card" key={key}>
                <span className="metric-label">{label}</span>
                <strong className="metric-value">
                  {liveData ? payload.metrics?.[key] ?? 0 : "—"}
                </strong>
                <p className="metric-subtext">{description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="panel">
          <h2>Hendelser</h2>

          {events.map((e, i) => (
            <p key={i}>
              {e.timeCreated} - {e.machine} - {e.id}
            </p>
          ))}
        </section>

        <section className="panel">
          <h2>Tjenester</h2>

          {services.map((s, i) => (
            <p key={i}>
              {s.service} - {s.status}
            </p>
          ))}
        </section>

      </main>
    </div>
  );
}

export default App;