# Member 2: Remote Jobs, Job Alerts and Salary Insights

The Module 2 remote job files are restored because they were absent from the supplied main-branch snapshot. Module 1 local job routes and other members' features are retained.

## Run
Use the repository's existing npm installation and server/.env (see server/.env.example).
From the root:
```sh
node --test server/test/jobInput.test.js server/test/remoteJob.test.js server/test/module3.test.js
npm run build
npm run dev
```
Sign in with a job-seeker account. Open Remote Job Search, Job Alerts and Salary Insights from the dashboard.

## Job Alerts
A seeker can create, edit, pause, resume or delete an alert and request Send Now. An alert searches open local postings created in the previous seven days and Jobicy results published within the same interval. Remote results are limited to up to three 100-item pages and respect the provider's search filters. Every result links to the local detail page or its Jobicy listing. No matching postings means no email. The existing Gmail API integration sends to the account email only. Without Gmail credentials the UI reports that email was not sent.

To enable weekly sends, configure the existing Gmail variables in server/.env and set JOB_ALERTS_SCHEDULER_ENABLED=true and JOB_ALERTS_APP_URL to the accessible frontend origin. The scheduler runs on the backend after MongoDB connects and checks due alerts every minute. MongoDB leases coordinate concurrent workers, but exactly-once external delivery cannot be guaranteed after a crash. Codespaces sleeping or stopping pauses execution; a continuously running server is required for unattended alerts. Failed scheduled checks are retried after an hour. Send Now does not run while paused.

API: /api/job-alerts (GET, POST), /api/job-alerts/:id (PUT, DELETE), /api/job-alerts/:id/status (PATCH), /api/job-alerts/:id/send (POST).

## Salary Insights
Search a literal job title, optionally by local city, remote region and experience. The result compares monthly BDT sample values. Each salary range contributes its midpoint; a single numeric salary bound is used as reported. Annual values are divided by 12. Negotiable, undisclosed, zero, invalid and unsupported-period salaries are excluded. Recent matching Jobicy results are fetched or served from the one-hour cache and saved in MongoDB; existing remote records provide historical samples. Current daily conversion rates are used, not historical exchange rates. A minimum of three eligible postings per source is required to show lowest, median and highest values. The chart uses a common scale. It describes a sample of job postings, not a comprehensive labor market survey.

API: GET /api/salary-insights?title=Software%20Engineer&city=Dhaka&experienceLevel=junior

## Providers
- Jobicy Jobs API: https://jobicy.com/jobs-rss-feed — public listing links, not paid direct ATS URLs.
- ExchangeRate-API: https://www.exchangerate-api.com/docs/free — daily rates, attribution included.

Unit tests cover calculation and mocked delivery behavior. Real authentication, MongoDB persistence, Jobicy, and Gmail need end-to-end testing with the group's development environment. No new dependencies or secrets are included.
