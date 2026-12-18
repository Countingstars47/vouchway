export default function InterviewSession({
  session,
  answers,
  questionIndex,
  onAnswerChange,
  onQuestionChange,
  onSubmit,
  submitting,
}) {
  const question = session.questions[questionIndex];
  const answeredCount = Object.values(answers).filter((answer) => answer.trim()).length;
  const progress = (answeredCount / session.questions.length) * 100;

  return (
    <section className="interview-card interview-session" aria-label="Interview questions">
      <div className="interview-session-topline">
        <div>
          <p className="interview-eyebrow">LIVE PRACTICE</p>
          <h2>{session.jobTitle || "Job interview"}</h2>
          <p className="interview-session-resume">Using {session.resumeTitle}</p>
        </div>
        <span className={`interview-category interview-category--${question.category}`}>
          {question.category === "technical" ? "Technical" : "Behavioral"}
        </span>
      </div>

      <div
        className="interview-progress-track"
        role="progressbar"
        aria-label="Interview answer progress"
        aria-valuemin={0}
        aria-valuemax={session.questions.length}
        aria-valuenow={answeredCount}
      >
        <span style={{ width: `${progress}%` }} />
      </div>
      <div className="interview-question-meta">
        <span>Question {questionIndex + 1} of {session.questions.length}</span>
        <span>{answeredCount} of 8 answered</span>
      </div>

      <article className="interview-question">
        <h3>{question.question}</h3>
      </article>
      <label className="interview-field interview-answer-field">
        <span>Your answer</span>
        <textarea
          value={answers[question.id] || ""}
          onChange={(event) => onAnswerChange(question.id, event.target.value)}
          maxLength={3000}
          rows={9}
          placeholder="Take a moment to structure your response. Your answer is saved as you move between questions."
        />
        <small>{(answers[question.id] || "").length} / 3,000 characters</small>
      </label>

      <div className="interview-session-actions">
        <button
          className="interview-secondary-button"
          type="button"
          onClick={() => onQuestionChange(questionIndex - 1)}
          disabled={questionIndex === 0 || submitting}
        >
          Previous
        </button>
        {questionIndex < session.questions.length - 1 ? (
          <button
            className="interview-primary-button"
            type="button"
            onClick={() => onQuestionChange(questionIndex + 1)}
            disabled={submitting}
          >
            Next
          </button>
        ) : (
          <button
            className="interview-primary-button"
            type="button"
            onClick={onSubmit}
            disabled={submitting}
          >
            {submitting ? "Evaluating answers…" : "Submit Interview"}
          </button>
        )}
      </div>
      {submitting && (
        <p className="interview-status" role="status">
          Evaluating your answers. Please keep this page open.
        </p>
      )}
    </section>
  );
}
