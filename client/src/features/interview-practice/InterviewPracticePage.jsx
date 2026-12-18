import { useCallback, useEffect, useState } from "react";
import { logout, useSessionUser } from "../../common/session.js";
import InterviewHistory from "./InterviewHistory.jsx";
import InterviewProgress from "./InterviewProgress.jsx";
import InterviewResults from "./InterviewResults.jsx";
import InterviewSession from "./InterviewSession.jsx";
import InterviewSetup from "./InterviewSetup.jsx";
import { interviewApi } from "./interviewApi.js";
import "./interview-practice.css";

function updateSessionUrl(sessionId) {
  const url = new URL(window.location.href);
  if (sessionId) url.searchParams.set("session", sessionId);
  else url.searchParams.delete("session");
  window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
}

function readAnswers(session) {
  return Object.fromEntries(
    session.questions.map((question) => [
      question.id,
      session.answers?.find((answer) => answer.questionId === question.id)?.answer || "",
    ]),
  );
}

export default function InterviewPracticePage() {
  const user = useSessionUser();
  const [resumes, setResumes] = useState([]);
  const [history, setHistory] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [resumeId, setResumeId] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [activeSession, setActiveSession] = useState(null);
  const [report, setReport] = useState(null);
  const [answers, setAnswers] = useState({});
  const [questionIndex, setQuestionIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const refreshHistory = useCallback(async () => {
    const result = await interviewApi.history();
    setHistory(Array.isArray(result?.sessions) ? result.sessions : []);
    setMetrics(result?.metrics || null);
  }, []);

  const openSession = useCallback(async (sessionId) => {
    setError("");
    setLoading(true);
    try {
      const result = await interviewApi.getSession(sessionId);
      const session = result?.session;
      if (!session) throw new Error("Interview report could not be loaded.");
      updateSessionUrl(session._id);
      if (session.status === "completed") {
        setReport(session);
        setActiveSession(null);
        setAnswers({});
      } else {
        setReport(null);
        setActiveSession(session);
        setAnswers(readAnswers(session));
        setQuestionIndex(0);
        setSubmitting(session.status === "evaluating");
      }
    } catch (requestError) {
      setError(requestError.message || "Interview report could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user || user.role !== "job_seeker") {
      setLoading(false);
      return undefined;
    }
    let active = true;
    async function loadWorkspace() {
      setLoading(true);
      setError("");
      try {
        const [resumeResult, historyResult] = await Promise.all([
          interviewApi.resumes(),
          interviewApi.history(),
        ]);
        if (!active) return;
        const availableResumes = Array.isArray(resumeResult?.resumes)
          ? resumeResult.resumes
          : [];
        setResumes(availableResumes);
        setResumeId((current) => current || availableResumes[0]?._id || "");
        setHistory(Array.isArray(historyResult?.sessions) ? historyResult.sessions : []);
        setMetrics(historyResult?.metrics || null);

        const requestedSessionId = new URLSearchParams(window.location.search).get("session");
        if (requestedSessionId) {
          const sessionResult = await interviewApi.getSession(requestedSessionId);
          if (!active) return;
          const session = sessionResult?.session;
          if (!session) throw new Error("Interview session could not be loaded.");
          if (session.status === "completed") setReport(session);
          else {
            setActiveSession(session);
            setAnswers(readAnswers(session));
            setSubmitting(session.status === "evaluating");
          }
        }
      } catch (requestError) {
        if (active) setError(requestError.message || "Could not load interview practice.");
      } finally {
        if (active) setLoading(false);
      }
    }
    loadWorkspace();
    return () => {
      active = false;
    };
  }, [user]);

  async function generateInterview(event) {
    event.preventDefault();
    setError("");
    setGenerating(true);
    try {
      const result = await interviewApi.generate({
        resumeId,
        jobTitle: jobTitle.trim(),
        jobDescription: jobDescription.trim(),
      });
      if (!result?.session?.questions || result.session.questions.length !== 8) {
        throw new Error("The interview question set could not be loaded.");
      }
      const session = result.session;
      setActiveSession(session);
      setReport(null);
      setAnswers(readAnswers(session));
      setQuestionIndex(0);
      setSubmitting(false);
      updateSessionUrl(session._id);
      await refreshHistory();
    } catch (requestError) {
      setError(requestError.message || "Could not generate interview questions.");
    } finally {
      setGenerating(false);
    }
  }

  function changeAnswer(questionId, answer) {
    setAnswers((current) => ({ ...current, [questionId]: answer }));
  }

  async function submitInterview() {
    if (!activeSession || submitting) return;
    if (!window.confirm("Submit all eight answers for AI evaluation? You will not be able to edit them after submission.")) {
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      const submittedAnswers = activeSession.questions.map((question) => ({
        questionId: question.id,
        answer: answers[question.id] || "",
      }));
      const result = await interviewApi.submit(activeSession._id, submittedAnswers);
      if (!result?.session || result.session.status !== "completed") {
        throw new Error("The interview evaluation could not be loaded.");
      }
      setReport(result.session);
      setActiveSession(null);
      updateSessionUrl(result.session._id);
      await refreshHistory();
    } catch (requestError) {
      setError(requestError.message || "Could not submit interview answers.");
      setSubmitting(false);
    }
  }

  function startNewInterview() {
    setActiveSession(null);
    setReport(null);
    setAnswers({});
    setQuestionIndex(0);
    setJobTitle("");
    setJobDescription("");
    setError("");
    setSubmitting(false);
    updateSessionUrl(null);
  }

  function handleLogout() {
    logout();
  }

  if (!user) {
    return <main className="interview-practice-page"><p role="status">Loading your workspace…</p></main>;
  }

  return (
    <div className="interview-practice-page">
      <header className="interview-practice-header">
        <a className="interview-brand" href="/dashboard" aria-label="VouchWay home">
          <span aria-hidden="true">V</span> VouchWay<span>.</span>
        </a>
        <div>
          <a href="/dashboard">Dashboard</a>
          <button type="button" onClick={handleLogout}>Log out</button>
        </div>
      </header>

      <main className="interview-practice-main">
        <div className="interview-page-heading">
          <p className="interview-eyebrow">CAREER TOOLKIT</p>
          <h1>AI Interview Practice</h1>
          <p>Prepare for your next opportunity with role-specific questions and actionable feedback.</p>
        </div>

        {user.role !== "job_seeker" ? (
          <div className="interview-notice" role="alert">
            AI Interview Practice is available to Job Seekers. <a href="/dashboard">Return to dashboard</a>
          </div>
        ) : (
          <>
            {error && <div className="interview-notice" role="alert">{error}</div>}
            {loading ? (
              <p className="interview-status" role="status">Loading resumes and interview history…</p>
            ) : (
              <>
                {report ? (
                  <InterviewResults session={report} onNewInterview={startNewInterview} />
                ) : activeSession ? (
                  <>
                    <div className="interview-session-actions-top">
                      <button
                        className="interview-link-button"
                        type="button"
                        onClick={startNewInterview}
                        disabled={submitting}
                      >
                        ← New interview
                      </button>
                    </div>
                    <InterviewSession
                      session={activeSession}
                      answers={answers}
                      questionIndex={questionIndex}
                      onAnswerChange={changeAnswer}
                      onQuestionChange={setQuestionIndex}
                      onSubmit={submitInterview}
                      submitting={submitting}
                    />
                  </>
                ) : (
                  <InterviewSetup
                    resumes={resumes}
                    resumeId={resumeId}
                    jobTitle={jobTitle}
                    jobDescription={jobDescription}
                    loading={generating}
                    onResumeChange={setResumeId}
                    onJobTitleChange={setJobTitle}
                    onDescriptionChange={setJobDescription}
                    onSubmit={generateInterview}
                  />
                )}
                <InterviewProgress metrics={metrics} />
                <InterviewHistory
                  sessions={history}
                  onOpen={openSession}
                  selectedId={report?._id || activeSession?._id}
                />
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}
