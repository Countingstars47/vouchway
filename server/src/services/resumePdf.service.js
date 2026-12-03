const puppeteer = require("puppeteer");
const { createProfessionalResumeHtml } = require("../templates/resume/professional.template");

const MAX_ACTIVE_GENERATIONS = 2;
const MAX_QUEUED_GENERATIONS = 6;
const MAX_QUEUE_WAIT_MS = 10000;
const BROWSER_LAUNCH_TIMEOUT_MS = 30000;
const GENERATION_TIMEOUT_MS = 30000;

class ResumePdfError extends Error {
  constructor(message, code, status) {
    super(message);
    this.name = "ResumePdfError";
    this.code = code;
    this.status = status;
  }
}

let browserPromise;
let activeGenerations = 0;
const generationQueue = [];

function createRelease() {
  let released = false;
  return function releaseGenerationSlot() {
    if (released) return;
    released = true;
    const next = generationQueue.shift();
    if (next) {
      clearTimeout(next.timer);
      next.resolve(createRelease());
      return;
    }
    activeGenerations -= 1;
  };
}

function acquireGenerationSlot() {
  if (activeGenerations < MAX_ACTIVE_GENERATIONS) {
    activeGenerations += 1;
    return Promise.resolve(createRelease());
  }
  if (generationQueue.length >= MAX_QUEUED_GENERATIONS) {
    return Promise.reject(
      new ResumePdfError(
        "PDF generation is busy. Please try again shortly.",
        "PDF_QUEUE_FULL",
        503,
      ),
    );
  }

  return new Promise((resolve, reject) => {
    const queued = {
      resolve,
      reject,
      timer: undefined,
    };
    queued.timer = setTimeout(() => {
      const index = generationQueue.indexOf(queued);
      if (index === -1) return;
      generationQueue.splice(index, 1);
      reject(
        new ResumePdfError(
          "PDF generation is busy. Please try again shortly.",
          "PDF_QUEUE_TIMEOUT",
          503,
        ),
      );
    }, MAX_QUEUE_WAIT_MS);
    generationQueue.push(queued);
  });
}

function getBrowser() {
  if (!browserPromise) {
    let pending;
    pending = puppeteer
      .launch({
        headless: true,
        timeout: BROWSER_LAUNCH_TIMEOUT_MS,
        args: ["--disable-dev-shm-usage"],
      })
      .then((browser) => {
        browser.once("disconnected", () => {
          if (browserPromise === pending) {
            browserPromise = undefined;
          }
        });
        return browser;
      })
      .catch((error) => {
        if (browserPromise === pending) {
          browserPromise = undefined;
        }
        throw error;
      });
    browserPromise = pending;
  }
  return browserPromise;
}

async function renderPdf(browser, html) {
  let page;
  let timeout;
  try {
    page = await browser.newPage();
    await page.setJavaScriptEnabled(false);
    page.setDefaultNavigationTimeout(GENERATION_TIMEOUT_MS);
    await page.setContent(html, {
      waitUntil: "load",
      timeout: GENERATION_TIMEOUT_MS,
    });

    const pdfPromise = page.pdf({
      format: "A4",
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: true,
      headerTemplate: "<div></div>",
      footerTemplate:
        '<div style="width:100%;margin:0 17mm;color:#777;font:8px Arial,sans-serif;text-align:right">Page <span class="pageNumber"></span> / <span class="totalPages"></span></div>',
      margin: {
        top: "17mm",
        right: "17mm",
        bottom: "19mm",
        left: "17mm",
      },
      timeout: GENERATION_TIMEOUT_MS,
    });
    const timeoutPromise = new Promise((_, reject) => {
      timeout = setTimeout(
        () =>
          reject(
            new ResumePdfError(
              "PDF generation timed out. Please try again.",
              "PDF_GENERATION_TIMEOUT",
              504,
            ),
          ),
        GENERATION_TIMEOUT_MS,
      );
    });

    const buffer = await Promise.race([pdfPromise, timeoutPromise]);
    return Buffer.from(buffer);
  } catch (error) {
    if (error instanceof ResumePdfError) throw error;
    if (error?.name === "TimeoutError") {
      throw new ResumePdfError(
        "PDF generation timed out. Please try again.",
        "PDF_GENERATION_TIMEOUT",
        504,
      );
    }
    throw new ResumePdfError(
      "Unable to render the resume PDF.",
      "PDF_RENDER_FAILED",
      500,
    );
  } finally {
    clearTimeout(timeout);
    if (page) {
      try {
        await page.close();
      } catch (error) {
        console.error("Resume PDF page cleanup failed.", {
          name: error instanceof Error ? error.name : "UnknownError",
        });
      }
    }
  }
}

async function generateResumePdf(resume) {
  const releaseSlot = await acquireGenerationSlot();
  try {
    let browser;
    try {
      browser = await getBrowser();
    } catch {
      throw new ResumePdfError(
        "The PDF renderer is temporarily unavailable.",
        "PDF_BROWSER_UNAVAILABLE",
        503,
      );
    }
    const html = createProfessionalResumeHtml(resume);
    return await renderPdf(browser, html);
  } finally {
    releaseSlot();
  }
}

async function closeResumePdfBrowser() {
  const pending = browserPromise;
  browserPromise = undefined;
  if (!pending) return;

  const browser = await pending;
  if (browser.connected) {
    await browser.close();
  }
}

module.exports = {
  ResumePdfError,
  closeResumePdfBrowser,
  generateResumePdf,
};
