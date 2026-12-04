import { asApiError } from "../lib/api.ts";
import type { WorkspaceProps, ProjectList } from "../types.ts";
import React, { useEffect, useRef, useState } from "react";
import WorkspaceShell from "../components/WorkspaceShell.tsx";
import { Button, Input, Select, Badge, Card } from "../components/ui";
import type { SelectOption } from "../components/ui";
import Modal from "../components/Modal.tsx";
import { projectStatuses } from "../lib/constants.ts";
import { exportCSV } from "../lib/drafts.tsx";

const initialForm = {
  name: "",
  department: "",
  starts_on: "",
  ends_on: "",
  location: "",
  description: "",
};

const statusOptions: SelectOption[] = [
  { value: "", label: "全部状态" },
  ...Object.entries(projectStatuses).map(([value, label]) => ({
    value,
    label,
  })),
];

export default function ProjectsPage({
  session,
  api,
  onNavigate,
  logout,
  logoutPending,
  parentError,
  onSessionIssue,
  section,
}: WorkspaceProps & { section?: "hours" | "materials" }) {
  const title =
    section === "hours"
      ? "时长管理"
      : section === "materials"
        ? "项目材料"
        : "项目台账";
  const openProject = (id: string) =>
    onNavigate(
      section
        ? `/${section}?project=${encodeURIComponent(id)}`
        : `/projects/${id}`,
    );

  const [data, setData] = useState<ProjectList | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [revision, setRevision] = useState(0);
  const [status, setStatus] = useState("");
  const [department, setDepartment] = useState("");
  const [view, setView] = useState("all");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(() => new Set<string>());
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(initialForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const lock = useRef(false);
  const mounted = useRef(false);
  const requestID = useRef(0);

  const canCreate = session.user.groups.some((g) =>
    ["super_admin", "activity_admin"].includes(g),
  );
  const isData = session.user.groups.includes("data_admin");
  const isSuper = session.user.groups?.includes("super_admin");

  const load = async () => {
    const id = ++requestID.current;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        page: String(page),
        page_size: "20",
      });
      if (appliedQuery) params.set("q", appliedQuery);
      if (status) params.set("status", status);
      if (department) params.set("department", department);
      if (view === "pending") params.set("view", "pending");
      const result = await api(`/activity/projects?${params}`);
      if (mounted.current && id === requestID.current) {
        setData(result);
        setSelected(new Set<string>());
      }
    } catch (cause) {
      const e = asApiError(cause);
      if (mounted.current && id === requestID.current) {
        if (e.status === 401 || e.code === 200009) onSessionIssue(e);
        else setError(e.message);
      }
    } finally {
      if (mounted.current && id === requestID.current) setLoading(false);
    }
  };

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      requestID.current++;
    };
  }, []);

  useEffect(() => {
    load();
  }, [page, status, department, view, appliedQuery, revision]);

  const search = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPage(1);
    setAppliedQuery(query.trim());
    setRevision((v) => v + 1);
  };

  const resetFilters = () => {
    setQuery("");
    setAppliedQuery("");
    setRevision((v) => v + 1);
    setStatus("");
    setDepartment("");
    setView("all");
    setPage(1);
  };

  const createProject = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (lock.current) return;
    if (form.ends_on < form.starts_on) {
      setFormError("结束日期不能早于开始日期。");
      return;
    }
    lock.current = true;
    setSaving(true);
    setFormError("");
    try {
      const p = await api("/activity/projects", {
        method: "POST",
        headers: { "X-Requested-With": "XMLHttpRequest" },
        body: JSON.stringify(form),
      });
      if (!mounted.current) return;
      setCreating(false);
      setForm(initialForm);
      setNotice("项目已创建，当前状态为立项。");
      onNavigate(`/projects/${p.id}`);
    } catch (cause) {
      const e = asApiError(cause);
      if (mounted.current) {
        if (e.status === 401 || e.code === 200009) onSessionIssue(e);
        else
          setFormError(
            e.status === 400
              ? "请检查项目名称、部门、地点和活动日期。"
              : e.message,
          );
      }
    } finally {
      lock.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (!data?.items?.length) return;
    if (selected.size === data.items.length) setSelected(new Set<string>());
    else setSelected(new Set(data.items.map((p) => p.id)));
  };

  const exportSelected = () => {
    const rows = (data?.items || []).filter((p) => selected.has(p.id));
    if (!rows.length) {
      setNotice("请先勾选要导出的项目。");
      return;
    }
    exportCSV("项目台账导出.csv", [
      ["编号", "名称", "部门", "负责人", "开始", "结束", "地点", "状态"],
      ...rows.map((p) => [
        p.code,
        p.name,
        p.department,
        p.owner_name,
        p.starts_on,
        p.ends_on,
        p.location,
        p.status,
      ]),
    ]);
    setNotice(`已导出 ${rows.length} 个项目。`);
  };

  const getStatusVariant = (statusValue: string) => {
    const map: Record<string, "draft" | "active" | "completed" | "rejected" | "warning"> = {
      draft: "draft",
      recruiting: "active",
      serving: "active",
      pending: "warning",
      completed: "completed",
      rejected: "rejected",
    };
    return map[statusValue] || "draft";
  };

  // Department options from API data
  const departmentOptions: SelectOption[] = [
    { value: "", label: "全部部门" },
    ...(data?.departments || []).map((dept) => ({
      value: dept,
      label: dept,
    })),
  ];

  return (
    <WorkspaceShell
      session={session}
      logout={logout}
      logoutPending={logoutPending}
      onNavigate={onNavigate}
      parentError={parentError}
      currentPage={section || "projects"}
    >
      <div className="p-8">
        {/* Header */}
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-h1 text-foreground mb-2">{title}</h1>
            <p className="text-sm text-muted-foreground">
              管理志愿服务项目的全生命周期
            </p>
          </div>
          {canCreate && (
            <Button onClick={() => setCreating(true)}>
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              新建项目
            </Button>
          )}
        </div>

        {/* Filters Bar */}
        <Card className="mb-6">
          <form onSubmit={search} className="flex flex-wrap gap-4 items-end">
            {/* Search Input */}
            <div className="flex-1 min-w-[240px]">
              <Input
                placeholder="搜索项目名称、编号..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            {/* Status Filter */}
            <div className="w-48">
              <Select
                options={statusOptions}
                value={status}
                onChange={setStatus}
                placeholder="全部状态"
              />
            </div>

            {/* Department Filter */}
            <div className="w-48">
              <Select
                options={departmentOptions}
                value={department}
                onChange={setDepartment}
                placeholder="全部部门"
              />
            </div>

            {/* View Toggle */}
            <div className="flex gap-2">
              <Button
                type="button"
                variant={view === "all" ? "primary" : "ghost"}
                size="md"
                onClick={() => setView("all")}
              >
                全部
              </Button>
              <Button
                type="button"
                variant={view === "pending" ? "primary" : "ghost"}
                size="md"
                onClick={() => setView("pending")}
              >
                待审核
              </Button>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-2">
              <Button type="submit" size="md">搜索</Button>
              <Button type="button" variant="ghost" size="md" onClick={resetFilters}>
                重置
              </Button>
            </div>
          </form>

          {/* Bulk Actions */}
          {selected.size > 0 && (
            <div className="mt-4 pt-4 border-t border-border flex items-center gap-4">
              <span className="text-sm text-muted-foreground">
                已选择 {selected.size} 项
              </span>
              <Button variant="secondary" size="sm" onClick={exportSelected}>
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                导出
              </Button>
            </div>
          )}
        </Card>

        {/* Error State */}
        {error && (
          <Card className="mb-6 border-destructive bg-status-rejected-bg">
            <p className="text-destructive">{error}</p>
          </Card>
        )}

        {/* Notice */}
        {notice && (
          <Card className="mb-6 border-primary bg-status-active-bg">
            <div className="flex items-center justify-between">
              <p className="text-primary">{notice}</p>
              <button
                onClick={() => setNotice("")}
                className="text-primary hover:text-primary-hover"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
          </Card>
        )}

        {/* Loading State */}
        {loading && (
          <div className="flex justify-center py-16">
            <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
          </div>
        )}

        {/* Projects Table */}
        {!loading && data && (
          <div className="table-wrapper">
            <table className="table">
              <thead>
                <tr>
                  <th className="w-12">
                    <input
                      type="checkbox"
                      checked={data.items.length > 0 && selected.size === data.items.length}
                      onChange={toggleAll}
                      className="w-4 h-4 rounded border-border text-primary focus:ring-2 focus:ring-primary/20"
                    />
                  </th>
                  <th>编号</th>
                  <th>项目名称</th>
                  <th>部门</th>
                  <th>负责人</th>
                  <th>活动时间</th>
                  <th>状态</th>
                  <th className="text-right">操作</th>
                </tr>
              </thead>
              <tbody>
                {data.items.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center py-16 text-muted-foreground">
                      暂无项目数据
                    </td>
                  </tr>
                ) : (
                  data.items.map((project) => (
                    <tr key={project.id} className="group">
                      <td>
                        <input
                          type="checkbox"
                          checked={selected.has(project.id)}
                          onChange={() => toggle(project.id)}
                          className="w-4 h-4 rounded border-border text-primary focus:ring-2 focus:ring-primary/20"
                        />
                      </td>
                      <td className="font-mono text-xs text-muted-foreground">
                        {project.code}
                      </td>
                      <td>
                        <button
                          onClick={() => openProject(project.id)}
                          className="font-medium text-foreground hover:text-primary transition-colors text-left"
                        >
                          {project.name}
                        </button>
                      </td>
                      <td className="text-muted-foreground">{project.department}</td>
                      <td className="text-muted-foreground">{project.owner_name}</td>
                      <td className="text-muted-foreground tabular">
                        {project.starts_on}
                        {project.ends_on && project.ends_on !== project.starts_on && (
                          <> ~ {project.ends_on}</>
                        )}
                      </td>
                      <td>
                        <Badge variant={getStatusVariant(project.status)}>
                          {projectStatuses[project.status] || project.status}
                        </Badge>
                      </td>
                      <td className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openProject(project.id)}
                        >
                          查看
                          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <line x1="5" y1="12" x2="19" y2="12" />
                            <polyline points="12 5 19 12 12 19" />
                          </svg>
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {!loading && data && data.total > 0 && (
          <div className="mt-6 flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              共 {data.total} 条，第 {page} / {Math.ceil(data.total / 20)} 页
            </p>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                size="sm"
                disabled={page === 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                上一页
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={page >= Math.ceil(data.total / 20)}
                onClick={() => setPage((p) => p + 1)}
              >
                下一页
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Create Project Modal */}
      {creating && (
        <Modal onClose={() => !saving && setCreating(false)}>
          <div className="bg-card rounded-lg p-8 max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <h2 className="text-h2 text-foreground mb-6">新建项目</h2>
            <form onSubmit={createProject} className="space-y-6">
              <Input
                label="项目名称"
                placeholder="输入项目名称"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
              <Input
                label="主办部门"
                placeholder="输入主办部门"
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                required
              />
              <div className="grid grid-cols-2 gap-4">
                <Input
                  type="date"
                  label="开始日期"
                  value={form.starts_on}
                  onChange={(e) => setForm({ ...form, starts_on: e.target.value })}
                  required
                />
                <Input
                  type="date"
                  label="结束日期"
                  value={form.ends_on}
                  onChange={(e) => setForm({ ...form, ends_on: e.target.value })}
                  required
                />
              </div>
              <Input
                label="活动地点"
                placeholder="输入活动地点"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                required
              />
              <div>
                <label className="block text-sm font-medium text-foreground mb-3">
                  项目描述
                </label>
                <textarea
                  className="input min-h-[120px] resize-none"
                  placeholder="输入项目描述"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>

              {formError && (
                <div className="p-4 bg-status-rejected-bg border border-status-rejected-border rounded-md">
                  <p className="text-sm text-status-rejected-text">{formError}</p>
                </div>
              )}

              <div className="flex gap-3 justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => !saving && setCreating(false)}
                  disabled={saving}
                >
                  取消
                </Button>
                <Button type="submit" isLoading={saving}>
                  创建项目
                </Button>
              </div>
            </form>
          </div>
        </Modal>
      )}
    </WorkspaceShell>
  );
}
