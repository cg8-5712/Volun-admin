import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { asApiError } from "../lib/api.ts";
import type { HistoricalActivityList, WorkspaceProps } from "../types.ts";
import Modal from "./Modal.tsx";
import { Alert, Button } from "./ui";

export default function HistoricalActivities({
  api,
  onClose,
  onSessionIssue,
}: Pick<WorkspaceProps, "api" | "onSessionIssue"> & { onClose: () => void }) {
  const [data, setData] = useState<HistoricalActivityList | null>(null);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [listError, setListError] = useState("");
  const [importError, setImportError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setListError("");
    api(`/admin/historical-activities?page=${page}`, {
      signal: controller.signal,
    })
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        const error = asApiError(cause);
        if (error.status === 401 || error.code === 200009)
          onSessionIssue(error);
        else setListError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [api, onSessionIssue, page, revision]);

  const upload = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get("ledger");
    if (importing || !(file instanceof File) || file.size === 0) return;
    setImporting(true);
    setImportError("");
    setNotice("");
    try {
      const result = await api("/admin/historical-activities/import", {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: file,
      });
      form.reset();
      setNotice(
        result.imported
          ? `已导入 ${result.imported} 条历史活动。`
          : "这批历史活动已导入过。",
      );
      setRevision((value) => value + 1);
    } catch (cause) {
      const error = asApiError(cause);
      if (error.status === 401 || error.code === 200009) onSessionIssue(error);
      else setImportError(error.message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal
      title="历史活动"
      onClose={onClose}
      locked={importing}
      className="historical-activities-dialog"
    >
      <div className="space-y-4 p-6">
        <form onSubmit={upload} className="flex flex-wrap items-end gap-3">
          <label className="grid min-w-0 gap-1 text-sm">
            WPS 台账（XLSX 或 UTF-8 CSV）
            <input
              type="file"
              name="ledger"
              accept=".xlsx,.csv"
              required
              disabled={importing}
              className="max-w-full"
            />
          </label>
          <Button type="submit" disabled={importing}>
            {importing ? "正在导入…" : "导入原表"}
          </Button>
        </form>
        {importError && <Alert variant="error">{importError}</Alert>}
        {notice && <p role="status">{notice}</p>}
        {listError && <Alert variant="error">{listError}</Alert>}
        {loading && <p role="status">正在读取历史活动…</p>}
        {!loading && !listError && data?.total === 0 && <p>暂无历史活动。</p>}
        {data && data.total > 0 && (
          <>
            <div
              className="overflow-x-auto"
              tabIndex={0}
              role="region"
              aria-label="历史活动台账表格"
            >
              <table className="w-full min-w-[980px] text-left text-sm">
                <thead className="bg-muted">
                  <tr>
                    {data.columns.map((column) => (
                      <th
                        key={column}
                        scope="col"
                        className="whitespace-nowrap px-3 py-2"
                      >
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row, index) => (
                    <tr
                      key={index}
                      className="border-b border-border align-top"
                    >
                      {row.map((cell, column) => (
                        <td
                          key={column}
                          className="whitespace-pre-wrap break-words px-3 py-2 last:min-w-[16rem]"
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>共 {data.total} 条</span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  disabled={loading || page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  上一页
                </Button>
                <span>第 {page} 页</span>
                <Button
                  variant="secondary"
                  disabled={loading || page * data.page_size >= data.total}
                  onClick={() => setPage(page + 1)}
                >
                  下一页
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
