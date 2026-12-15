import { useState } from "react";
import type { FormEvent } from "react";
import { asApiError } from "../lib/api.ts";
import type { WorkspaceProps } from "../types.ts";
import Modal from "./Modal.tsx";
import { Alert, Button } from "./ui";

export default function HistoricalActivities({
  api,
  onClose,
  onSessionIssue,
  onImported,
}: Pick<WorkspaceProps, "api" | "onSessionIssue"> & {
  onClose: () => void;
  onImported: (count: number) => void;
}) {
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");

  const upload = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const file = new FormData(event.currentTarget).get("ledger");
    if (importing || !(file instanceof File) || file.size === 0) return;
    setImporting(true);
    setError("");
    try {
      const result = await api("/admin/historical-activities/import", {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: file,
      });
      onImported(result.imported);
    } catch (cause) {
      const error = asApiError(cause);
      if (error.status === 401 || error.code === 200009) onSessionIssue(error);
      else setError(error.message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal title="导入历史项目" onClose={onClose} locked={importing}>
      <form onSubmit={upload} className="space-y-4 p-6">
        <p className="text-sm text-muted-foreground">
          支持 XLSX 或 UTF-8 CSV，最多 5 MB。导入后可在「全部项目」中查看。
        </p>
        <label className="grid min-w-0 gap-2 text-sm">
          WPS 台账原表
          <input
            type="file"
            name="ledger"
            accept=".xlsx,.csv"
            required
            disabled={importing}
            className="max-w-full"
          />
        </label>
        {error && <Alert variant="error">{error}</Alert>}
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={importing}
          >
            取消
          </Button>
          <Button type="submit" disabled={importing}>
            {importing ? "正在导入…" : "导入原表"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
