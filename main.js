/**
 * Jazireh Tizhooshan - Appwrite Function starter
 *
 * Important:
 * - This file is a safe starter, not a fully finished exam system.
 * - Set the environment variables listed in README.md in Appwrite Function settings.
 * - Keep APPWRITE_API_KEY secret. Never put it in browser-side HTML/JS or GitHub.
 *
 * Supported routes:
 *   GET  /                 health check
 *   GET  /exams            list active exams
 *   GET  /exam/questions?examId=...  list questions for one exam (no answer keys)
 *
 * More routes (registration, timed answering, grading, results and points)
 * should be added after confirming the Appwrite table IDs and auth setup.
 */

const requiredEnv = [
  "APPWRITE_FUNCTION_API_ENDPOINT",
  "APPWRITE_FUNCTION_PROJECT_ID",
  "APPWRITE_API_KEY",
  "JAZIREH_DATABASE_ID",
  "JAZIREH_EXAMS_TABLE_ID",
  "JAZIREH_QUESTIONS_TABLE_ID"
];

function missingEnv() {
  return requiredEnv.filter((key) => !process.env[key]);
}

function json(res, status, data) {
  return res.json(data, status);
}

function getHeader(req, name) {
  const headers = req.headers || {};
  const found = Object.keys(headers).find((key) => key.toLowerCase() === name.toLowerCase());
  return found ? headers[found] : undefined;
}

async function appwriteRequest(path, method = "GET", body) {
  const endpoint = process.env.APPWRITE_FUNCTION_API_ENDPOINT.replace(/\/+$/, "");
  const url = `${endpoint}${path}`;

  const response = await fetch(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      "X-Appwrite-Project": process.env.APPWRITE_FUNCTION_PROJECT_ID,
      "X-Appwrite-Key": process.env.APPWRITE_API_KEY
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });

  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { message: text };
  }

  if (!response.ok) {
    const error = new Error(data.message || `Appwrite request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return data;
}

function tableRowsPath(tableId, query = "") {
  const base =
    `/tablesdb/${encodeURIComponent(process.env.JAZIREH_DATABASE_ID)}` +
    `/tables/${encodeURIComponent(tableId)}/rows`;
  return query ? `${base}?${query}` : base;
}

function encodeQuery(key, value) {
  return `${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
}

export default async ({ req, res, log, error }) => {
  try {
    const missing = missingEnv();
    if (missing.length) {
      return json(res, 500, {
        ok: false,
        message: "تنظیمات Function کامل نیست.",
        missingEnvironmentVariables: missing
      });
    }

    const method = (req.method || "GET").toUpperCase();
    const path = (req.path || "/").split("?")[0];

    if (method === "GET" && path === "/") {
      return json(res, 200, {
        ok: true,
        message: "Jazireh API is running"
      });
    }

    if (method === "GET" && path === "/exams") {
      const queries = [
        `queries[]=${encodeURIComponent(JSON.stringify({ method: "equal", attribute: "isActive", values: [true] }))}`,
        `limit=100`
      ].join("&");

      const result = await appwriteRequest(
        tableRowsPath(process.env.JAZIREH_EXAMS_TABLE_ID, queries)
      );

      const exams = (result.rows || []).map((row) => ({
        $id: row.$id,
        title: row.title,
        subject: row.subject,
        questionCount: row.questionCount,
        durationPerQuestion: row.durationPerQuestion,
        pointsPerCorrect: row.pointsPerCorrect,
        startAt: row.startAt
      }));

      return json(res, 200, { ok: true, exams });
    }

    if (method === "GET" && path === "/exam/questions") {
      const examId = req.query?.examId;
      if (!examId) {
        return json(res, 400, { ok: false, message: "examId الزامی است." });
      }

      const queries = [
        `queries[]=${encodeURIComponent(JSON.stringify({ method: "equal", attribute: "examId", values: [examId] }))}`,
        `orderAsc=questionNumber`,
        `limit=30`
      ].join("&");

      const result = await appwriteRequest(
        tableRowsPath(process.env.JAZIREH_QUESTIONS_TABLE_ID, queries)
      );

      const questions = (result.rows || []).map((row) => ({
        $id: row.$id,
        questionNumber: row.questionNumber,
        questionText: row.questionText,
        optionA: row.optionA,
        optionB: row.optionB,
        optionC: row.optionC,
        optionD: row.optionD,
        subject: row.subject
      }));

      return json(res, 200, { ok: true, questions });
    }

    return json(res, 404, { ok: false, message: "مسیر پیدا نشد." });
  } catch (err) {
    error?.(err?.message || String(err));
    return json(res, err.status || 500, {
      ok: false,
      message: err.message || "خطای نامشخص در سرور"
    });
  }
};
