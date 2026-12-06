import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import fs from "fs"
import multer from "multer"
import path from "path"

const UPLOAD_DIR = process.env.MEDUSA_UPLOAD_DIR || "/var/lib/apeks/uploads"
const MAX_FILE_BYTES = 512 * 1024 * 1024

function sanitizeFilename(originalName: string): string {
  const base = path.basename(String(originalName || "file"))
  const ext = path.extname(base).toLowerCase().replace(/[^a-z0-9.]/g, "")
  const stem = path
    .basename(base, path.extname(base))
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64)
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  return `${unique}-${stem || "file"}${ext}`
}

const storage = multer.diskStorage({
  destination(_req, _file, cb) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true })
    cb(null, UPLOAD_DIR)
  },
  filename(_req, file, cb) {
    cb(null, sanitizeFilename(file.originalname))
  },
})

const uploadMiddleware = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_BYTES,
    files: 20,
  },
}).array("files", 20)

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const uploadTimeoutMs = 30 * 60 * 1000
  req.setTimeout(uploadTimeoutMs)
  const rawServer = (req as any).socket?.server
  if (rawServer && typeof rawServer.requestTimeout === "number" && rawServer.requestTimeout > 0 && rawServer.requestTimeout < uploadTimeoutMs) {
    rawServer.requestTimeout = uploadTimeoutMs
  }

  await new Promise<void>((resolve) => {
    uploadMiddleware(req as any, res as any, (err: any) => {
      if (err) {
        const partial = Array.isArray((req as any).files) ? (req as any).files : []
        for (const f of partial) {
          if (f?.path) {
            fs.promises.unlink(f.path).catch(() => {})
          }
        }
        const message =
          err?.code === "LIMIT_FILE_SIZE"
            ? "Файл превышает максимально допустимый размер (512 МБ)"
            : err?.message || "Ошибка загрузки файла на сервер"
        res.status(400).json({ message })
        resolve()
        return
      }
      const files = Array.isArray((req as any).files) ? (req as any).files : []
      if (!files.length) {
        res.status(400).json({ message: "Файлы не переданы" })
        resolve()
        return
      }
      const baseStatic = (
        process.env.MEDUSA_STATIC_URL ||
        `${(process.env.MEDUSA_BACKEND_URL || "").replace(/\/$/, "")}/static`
      ).replace(/\/$/, "")

      res.json({
        files: files.map((f: any) => ({
          id: f.filename,
          url: `${baseStatic}/${f.filename}`,
          name: f.originalname,
          size: f.size,
        })),
      })
      resolve()
    })
  })
}
