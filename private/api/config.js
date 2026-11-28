import fs from "fs";
import path from "path";

export default async function handler(req, res) {
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const token = body.token;

    if (!token || typeof token !== "string" || token.length > 4096) {
      return res.status(400).json({ error: "Missing or invalid CAPTCHA token." });
    }

    const provider = (process.env.CAPTCHA_PROVIDER || "turnstile").toLowerCase();
    const secretKey =
      provider === "recaptcha"
        ? process.env.RECAPTCHA_SECRET_KEY
        : process.env.TURNSTILE_SECRET_KEY;

    if (!secretKey) {
      return res.status(500).json({ error: "Server CAPTCHA secret key is not configured." });
    }

    const verifyUrl =
      provider === "recaptcha"
        ? "https://www.google.com/recaptcha/api/siteverify"
        : "https://challenges.cloudflare.com/turnstile/v0/siteverify";

    const formData = new URLSearchParams();
    formData.append("secret", secretKey);
    formData.append("response", token);

    const verifyRes = await fetch(verifyUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: formData.toString()
    });

    const outcome = await verifyRes.json();
    if (!outcome.success) {
      return res.status(403).json({
        error: "CAPTCHA verification failed. Please complete the challenge again."
      });
    }

    const privateDir = path.join(process.cwd(), "private");
    const pdfFile = fs.existsSync(privateDir)
      ? fs.readdirSync(privateDir).find((f) => f.toLowerCase().endsWith(".pdf"))
      : null;

    if (!pdfFile) {
      return res.status(404).json({ error: "Protected PDF not found on server." });
    }

    const pdfBuffer = fs.readFileSync(path.join(privateDir, pdfFile));
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'attachment; filename="NEET_UG_2026_Score_Card.pdf"');
    res.setHeader("Content-Length", pdfBuffer.length);
    return res.status(200).send(pdfBuffer);
  } catch (err) {
    return res.status(500).json({ error: "Internal verification error." });
  }
      }
