export default function InterviewSetup({
  resumes,
  resumeId,
  jobTitle,
  jobDescription,
  loading,
  onResumeChange,
  onJobTitleChange,
  onDescriptionChange,
  onSubmit,
}) {
  return (
    <form className="interview-card interview-setup" onSubmit={onSubmit}>
      <div className="interview-card-heading">
        <p className="interview-eyebrow">PERSONALIZED PRACTICE</p>
        <h2>Set up your interview</h2>
        <p>Choose a resume version and add the job description to get role-specific questions.</p>
      </div>

      {!resumes.length ? (
        <div className="interview-empty">
          <strong>No saved resumes yet</strong>
          <p>Create a resume in Resume Workspace before starting interview practice.</p>
          <a className="interview-secondary-button" href="/dashboard/resumes">Open Resume Workspace</a>
        </div>
      ) : (
        <>
          <label className="interview-field">
            <span>Resume version</span>
            <select value={resumeId} onChange={(event) => onResumeChange(event.target.value)} required>
              <option value="">Select a saved resume</option>
              {resumes.map((resume) => (
                <option key={resume._id} value={resume._id}>{resume.title}</option>
              ))}
            </select>
          </label>
          <label className="interview-field">
            <span>Job title <small>Optional</small></span>
            <input
              type="text"
              maxLength={120}
              value={jobTitle}
              onChange={(event) => onJobTitleChange(event.target.value)}
              placeholder="e.g. Frontend Engineer"
            />
          </label>
          <label className="interview-field">
            <span>Job description</span>
            <textarea
              value={jobDescription}
              onChange={(event) => onDescriptionChange(event.target.value)}
              minLength={20}
              maxLength={20000}
              rows={9}
              placeholder="Paste the responsibilities, qualifications and skills for the role…"
              required
            />
            <small>{jobDescription.length} / 20,000 characters · at least 20 required</small>
          </label>
          <div className="interview-form-actions">
            <button
              className="interview-primary-button"
              type="submit"
              disabled={loading || !resumeId || jobDescription.trim().length < 20}
            >
              {loading ? "Generating questions…" : "Generate Interview"}
            </button>
            <span>Eight questions · five technical · three behavioral</span>
          </div>
        </>
      )}
    </form>
  );
}
