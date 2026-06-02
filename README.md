# m2skills

蒐集 YouTube 連結 → 存進本地 DB → 分類成「可重拍成課程」的賺錢點子 → 匯出給 NotebookLM 分析。

零依賴:只用 Node 內建的 `http` 與 `node:sqlite`,不用 `npm install`。

## 啟動

```powershell
cd C:\code\m2skills
node server.js
```

或雙擊 `start.bat`。預設開在 **http://127.0.0.1:4178**(可用環境變數 `PORT` 改)。

## 怎麼用

1. 把一整串 YouTube 連結貼進輸入框 → 「加入收集庫」(自動解析、去重)。
2. 在表格直接填:**分類 / 主題 / 賺錢點子 / 可重拍課程筆記**,離開欄位自動存。
3. 點「匯出給 NotebookLM」→ 複製來源網址加進 NotebookLM 的 Sources,再貼分析 Prompt 讓它幫你拆主題。

## 資料

SQLite 檔在 `data/m2skills.db`(`videos` 表)。可用 `M2_DB` 環境變數改路徑。

## 支援的連結格式

`watch?v=` · `youtu.be/` · `/shorts/` · `/embed/` · `/live/`

## API

| Method | Path | 說明 |
|---|---|---|
| GET | `/api/videos` | 列出全部 |
| POST | `/api/videos` | body `{text}`,解析貼上的文字並批次新增 |
| PATCH | `/api/videos/:id` | 更新 `category/topic/money_idea/course_note/status/title/notes` |
| DELETE | `/api/videos/:id` | 刪除 |
| GET | `/api/export/notebooklm` | 取得來源網址清單 + 分析 Prompt |

## 之後接 NotebookLM skill

NotebookLM 目前沒有公開 API,所以現在走「匯出 → 手動貼入」的半自動流程。
未來若要全自動化,`/api/export/notebooklm` 已經把「來源清單 + 分析 prompt」備好,
接上自動化(瀏覽器自動化或官方 API)後,把分析結果寫回各列的
`topic / money_idea / category / course_note` 欄位即可。
