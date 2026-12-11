import { useMemo } from "react";
import { renderInline, renderMarkdown } from "./markdown.js";
import { DifficultyBadge, Icon, TestedBadge, TopicChips, VerifiedMark } from "./ui.jsx";

// How a problem looks to job seekers. Used by the problem page and by the
// editor's live preview, so the preview is always exactly what seekers will see.
export default function ProblemView({ problem, actions = null, placeholder = false }) {
  // Safe: the renderer escapes all HTML before adding its own tags.
  const statementHtml = useMemo(() => renderMarkdown(problem.description || ""), [problem.description]);

  return (
    <article className="pv">
      <header className="pv-head">
        <div className="pv-head-text">
          <h1 className={`pv-title${placeholder && !problem.title ? " pv-placeholder" : ""}`}>
            {problem.title || "Untitled problem"}
          </h1>
          <div className="pv-meta">
            <DifficultyBadge value={problem.difficulty} />
            <span className="pv-meta-item" title="Time limit per test, and memory limit">
              <Icon name="clock" className="pb-icon pb-icon--small" />
              {problem.timeLimit} s · 256 MB
            </span>
            {problem.solved && <span className="pv-solved">✓ Solved</span>}
            {problem.testedByAuthor && <TestedBadge small />}
            {problem.company && (
              <span className="pv-meta-item">
                <Icon name="building" className="pb-icon pb-icon--small" />
                <strong>{problem.company.name}</strong>
              </span>
            )}
            {problem.author && (
              <span className="pv-meta-item">
                by {problem.author.fullName}
                {problem.author.verified && <VerifiedMark company={problem.company?.name} />}
              </span>
            )}
          </div>
        </div>
        {actions && <div className="pv-actions">{actions}</div>}
      </header>

      {problem.description?.trim() ? (
        <div className="pb-markdown" dangerouslySetInnerHTML={{ __html: statementHtml }} />
      ) : (
        <p className="pv-placeholder">The problem statement will appear here.</p>
      )}

      <section className="pv-examples" aria-label="Examples">
        {problem.samples.map((sample, index) => (
          <div key={index} className="pv-example">
            <h2 className="pv-example-title">Example {index + 1}</h2>
            <div className="pv-example-block">
              <div className="pv-example-row">
                <span className="pv-example-label">Input</span>
                <pre>{sample.input || <span className="pv-placeholder">(empty)</span>}</pre>
              </div>
              <div className="pv-example-row">
                <span className="pv-example-label">Output</span>
                <pre>{sample.output || <span className="pv-placeholder">(expected output)</span>}</pre>
              </div>
              {sample.explanation?.trim() && (
                <div className="pv-example-row">
                  <span className="pv-example-label">Explanation</span>
                  <p dangerouslySetInnerHTML={{ __html: renderInline(sample.explanation) }} />
                </div>
              )}
            </div>
          </div>
        ))}
      </section>

      <footer className="pv-foot">
        <span className="pv-foot-label">Topics</span>
        {problem.topics.length ? (
          <TopicChips topics={problem.topics} />
        ) : (
          <span className="pv-placeholder">No topics yet</span>
        )}
      </footer>
    </article>
  );
}
