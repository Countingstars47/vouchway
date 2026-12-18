function scoreLabel(score) {
  if (score >= 9) return "Excellent";
  if (score >= 7) return "Strong";
  if (score >= 5) return "Developing";
  if (score > 0) return "Needs practice";
  return "No answer";
}

export default function InterviewResults({ session, onNewInterview }) {
  return (
    <section className="interview-results" aria-label="Interview evaluation report">
      <div className="interview-results-summary">
        <div>
          <p className="interview-eyebrow">PRACTICE REPORT</p>
          <h2>{session.jobTitle || "Interview practice"}</h2>
          <p>{session.resumeTitle} · {new Date(session.completedAt || session.createdAt).toLocaleDateString()}</p>
        </div>
        <div className="interview-total-score" aria-label={`Total score ${session.totalScore} out of 80`}>
          <strong>{session.totalScore}</strong>
          <span>/ 80</span>
          <small>{session.percentage}% overall</small>
        </div>
        <div className="interview-summary-stats">
          <div><strong>{session.percentage}%</strong><span>Overall</span></div>
          <div><strong>{session.averageScore} / 10</strong><span>Average</span></div>
          <div><strong>8</strong><span>Questions</span></div>
        </div>
      </div>

      <div className="interview-results-heading">
        <div>
          <p className="interview-eyebrow">QUESTION-BY-QUESTION</p>
          <h3>Your feedback</h3>
        </div>
        <button className="interview-primary-button" type="button" onClick={onNewInterview}>
          Start a New Interview
        </button>
      </div>

      <div className="interview-evaluation-list">
        {session.questions.map((question, index) => {
          const evaluation = session.evaluations.find(
            (item) => item.questionId === question.id,
          );
          return (
            <article className="interview-evaluation-card" key={question.id}>
              <div className="interview-evaluation-heading">
                <div>
                  <p className="interview-eyebrow">
                    QUESTION {index + 1} · {question.category}
                  </p>
                  <h4>{question.question}</h4>
                </div>
                <div className="interview-question-score">
                  <strong>{evaluation?.score ?? 0}</strong><span>/ 10</span>
                  <small>{scoreLabel(evaluation?.score ?? 0)}</small>
                </div>
              </div>
              <div className="interview-answer-review">
                <h5>Your answer</h5>
                <p>{session.answers.find((item) => item.questionId === question.id)?.answer || "No answer provided."}</p>
              </div>
              <div className="interview-feedback-grid">
                <div>
                  <h5>What went well</h5>
                  <p>{evaluation?.strengths || "No answer was provided."}</p>
                </div>
                <div>
                  <h5>What to improve</h5>
                  <p>{evaluation?.missing || "No answer was provided."}</p>
                </div>
              </div>
              <div className="interview-sample-answer">
                <h5>Sample improved answer</h5>
                <p>{evaluation?.sampleAnswer || "Build a concise answer using a real example from your own experience."}</p>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
