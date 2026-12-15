import { asApiError } from "../lib/api.ts";
import type {
  WorkspaceProps,
  ProjectList,
  CreateProject,
  Project,
} from "../types.ts";
import React, { useEffect, useRef, useState } from "react";
import WorkspaceShell from "../components/WorkspaceShell.tsx";
import HistoricalActivities from "../components/HistoricalActivities.tsx";
import Modal from "../components/Modal.tsx";
import Icon from "../components/Icon.tsx";
import { projectStatuses } from "../lib/constants.ts";
import { exportCSV } from "../lib/drafts.tsx";
import {
  Button,
  Input,
  Select,
  Badge,
  Card,
  CardHeader,
  CardContent,
  Dialog,
  Alert,
} from "../components/ui";
import type { BadgeVariant } from "../components/ui/Badge.tsx";

const statusVariants: Record<string, BadgeVariant> = {
  招募: "active",
  进行: "active",
  审核: "warning",
  通过: "completed",
  驳回: "rejected",
};

const initialForm = {
  name: "",
  department: "",
  starts_on: "",
  ends_on: "",
  location: "",
  description: "",
};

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
  const [historicalDetail, setHistoricalDetail] = useState<Project | null>(
    null,
  );
  const openProject = (project: Project) => {
    if (project.historical) {
      setHistoricalDetail(project);
      return;
    }
    const id = project.id;
    onNavigate(
      section
        ? `/${section}?project=${encodeURIComponent(id)}`
        : `/projects/${id}`,
    );
  };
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
  const [showHistory, setShowHistory] = useState(false);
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
      if (section) params.set("view", "workflow");
      if (view === "pending") {
        if (section) params.set("view", "workflow_pending");
        else params.set("view", "pending");
      }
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
  }, [
    page,
    status,
    department,
    view,
    appliedQuery,
    revision,
    section,
    isSuper,
  ]);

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

  const fields: Array<{
    key: keyof CreateProject;
    label: string;
    max?: number;
    full?: boolean;
    type?: string;
  }> = [
    { key: "name", label: "项目名称", max: 80, full: true },
    { key: "department", label: "主办部门", max: 80, full: true },
    { key: "starts_on", label: "开始日期", type: "date" },
    { key: "ends_on", label: "结束日期", type: "date" },
    { key: "location", label: "活动地点", max: 160, full: true },
  ];

  const totalPages = data
    ? Math.max(1, Math.ceil(data.total / data.page_size))
    : 1;

  const stats = data
    ? [
        {
          label: "全部项目",
          value: data.summary.project_count,
          unit: "项",
          description: isSuper
            ? "当前权限：全部项目"
            : isData
              ? "当前权限：已提交项目"
              : "当前权限：本人创建",
          icon: "folder",
        },
        {
          label: "正在招募",
          value: data.summary.recruiting_count,
          unit: "项",
          description: "处于招募阶段",
          icon: "people",
        },
        {
          label: "待跟进",
          value: data.summary.pending_count,
          unit: "项",
          description: "立项、筹备、招募、结项、意向",
          icon: "check",
        },
        {
          label: "认定时长",
          value: data.summary.recognized_hours ?? "—",
          unit: "小时",
          description: "时长模块暂未接入",
          icon: "clock",
        },
      ]
    : [];

  return (
    <WorkspaceShell
      session={session}
      route={section ? `/${section}` : "/projects"}
      crumb={title}
      onNavigate={onNavigate}
      logout={logout}
      logoutPending={logoutPending}
      projectCount={data?.summary?.project_count}
    >
      <div className="max-w-[1400px] mx-auto space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-foreground">{title}</h1>
          </div>
          <div className="flex flex-wrap gap-3">
            {!section && isSuper && (
              <Button variant="secondary" onClick={() => setShowHistory(true)}>
                导入历史项目
              </Button>
            )}
            <Button variant="secondary" onClick={exportSelected}>
              <svg
                className="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              导出所选
            </Button>
            <Button
              variant="primary"
              disabled={!canCreate}
              onClick={() => setCreating(true)}
            >
              <svg
                className="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              新建项目
            </Button>
          </div>
        </div>

        {!section && isSuper && showHistory && (
          <HistoricalActivities
            api={api}
            onClose={() => setShowHistory(false)}
            onSessionIssue={onSessionIssue}
            onImported={(count) => {
              setShowHistory(false);
              resetFilters();
              setNotice(
                count
                  ? `已导入 ${count} 条历史项目。`
                  : "这批历史项目已导入过。",
              );
            }}
          />
        )}
        {historicalDetail && (
          <Modal title="历史项目详情" onClose={() => setHistoricalDetail(null)}>
            <dl className="projects-history-detail">
              {[
                ["项目名称", historicalDetail.name],
                ["数据组负责人", historicalDetail.owner_name],
                ["涉及部门", historicalDetail.department],
                ["活动开始时间", historicalDetail.starts_on],
                ["活动结束时间", historicalDetail.ends_on],
                ["活动地点", historicalDetail.location],
                ["时长通过时间", historicalDetail.hours_approved_on],
                ["状态", historicalDetail.status],
                ["项目描述", historicalDetail.description],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value || "—"}</dd>
                </div>
              ))}
            </dl>
          </Modal>
        )}

        {/* Notifications */}
        {parentError && (
          <Alert variant="error" onClose={() => {}}>
            {parentError}
          </Alert>
        )}
        {notice && (
          <Alert variant="success" onClose={() => setNotice("")}>
            {notice}
          </Alert>
        )}

        {/* Stats Cards */}
        {data && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {stats.map((stat) => (
              <Card key={stat.label} className="projects-metric">
                <CardContent>
                  <div className="flex items-start justify-between mb-4">
                    <span className="text-sm font-medium text-muted-foreground">
                      {stat.label}
                    </span>
                    <span className="projects-metric-icon">
                      <Icon name={stat.icon} />
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2 mb-2">
                    <span className="projects-metric-value tabular-nums">
                      {stat.value}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {stat.unit}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {stat.description}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Main Content Card */}
        <Card>
          <CardHeader className="projects-list-header border-b border-border">
            <div className="flex items-center gap-4">
              <button
                onClick={() => {
                  setView("all");
                  setPage(1);
                }}
                className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${
                  view === "all"
                    ? "bg-primary-solid text-white"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                }`}
              >
                全部项目
              </button>
              <button
                onClick={() => {
                  setView("pending");
                  setPage(1);
                }}
                className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${
                  view === "pending"
                    ? "bg-primary-solid text-white"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                }`}
              >
                待我处理
              </button>
            </div>
          </CardHeader>

          <CardContent className="p-6 space-y-6">
            {/* Filters */}
            <form onSubmit={search} className="flex flex-wrap gap-3">
              <div className="w-full sm:w-auto sm:min-w-[240px] sm:flex-1">
                <Input
                  aria-label="搜索项目名称或编号"
                  placeholder="搜索项目名称或编号"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  maxLength={160}
                />
              </div>
              <Select
                value={status}
                onChange={(value) => {
                  setStatus(value);
                  setPage(1);
                }}
                options={[
                  { label: "全部状态", value: "" },
                  ...projectStatuses.map((s) => ({ label: s, value: s })),
                ]}
                className="w-[160px]"
              />
              <Select
                value={department}
                onChange={(value) => {
                  setDepartment(value);
                  setPage(1);
                }}
                options={[
                  { label: "全部部门", value: "" },
                  ...(data?.departments || []).map((d) => ({
                    label: d,
                    value: d,
                  })),
                ]}
                className="w-[160px]"
              />
              <Button type="submit" variant="secondary" disabled={loading}>
                查询
              </Button>
              <Button type="button" variant="ghost" onClick={resetFilters}>
                重置
              </Button>
            </form>

            {/* Filter Meta */}
            <div className="projects-result-meta">
              <span>共 {data?.total ?? 0} 个项目</span>
            </div>

            {/* Selection Bar */}
            {selected.size > 0 && (
              <div className="flex items-center gap-4 p-3 bg-primary/10 border border-primary/20 rounded-md">
                <span className="text-sm">
                  已选{" "}
                  <strong className="font-semibold">{selected.size}</strong> 项
                </span>
                <Button variant="link" size="sm" onClick={exportSelected}>
                  导出所选
                </Button>
                <Button
                  variant="link"
                  size="sm"
                  onClick={() => setSelected(new Set<string>())}
                >
                  取消选择
                </Button>
              </div>
            )}

            {/* Content */}
            {error ? (
              <div className="text-center py-16">
                <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-destructive/10 text-destructive mb-4">
                  <svg
                    className="w-8 h-8"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                </div>
                <h2 className="text-lg font-semibold text-foreground mb-2">
                  台账暂时无法读取
                </h2>
                <p className="text-muted-foreground mb-6">{error}</p>
                <Button variant="secondary" onClick={load}>
                  重新加载
                </Button>
              </div>
            ) : loading && !data ? (
              <div className="text-center py-16 text-muted-foreground">
                正在读取项目台账…
              </div>
            ) : data?.items?.length ? (
              <>
                <div
                  className="projects-table-desktop border border-border rounded-lg overflow-hidden"
                  aria-hidden="true"
                >
                  <div className="overflow-x-auto projects-table-wrap">
                    <table className="w-full text-sm">
                      <thead className="bg-muted/50 border-b border-border">
                        <tr>
                          <th className="w-12 px-4 py-3 text-left">
                            <input
                              type="checkbox"
                              checked={
                                data.items.length > 0 &&
                                selected.size === data.items.length
                              }
                              onChange={toggleAll}
                              className="rounded border-border"
                              aria-label="全选当前页项目"
                            />
                          </th>
                          <th className="px-4 py-3 text-left font-medium text-foreground">
                            项目名称 / 编号
                          </th>
                          <th className="px-4 py-3 text-left font-medium text-foreground">
                            活动负责人
                          </th>
                          <th className="px-4 py-3 text-left font-medium text-foreground">
                            涉及部门
                          </th>
                          <th className="px-4 py-3 text-left font-medium text-foreground">
                            活动时间 / 地点
                          </th>
                          <th className="px-4 py-3 text-left font-medium text-foreground">
                            当前状态
                          </th>
                          <th className="px-4 py-3 text-left font-medium text-foreground">
                            常用操作
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {data.items.map((p) => (
                          <tr
                            key={p.id}
                            className="hover:bg-muted/30 transition-colors"
                          >
                            <td className="px-4 py-3">
                              <input
                                type="checkbox"
                                checked={selected.has(p.id)}
                                onChange={() => toggle(p.id)}
                                className="rounded border-border"
                              />
                            </td>
                            <td className="px-4 py-3">
                              <button
                                onClick={() => openProject(p)}
                                className="font-medium text-primary hover:underline text-left"
                              >
                                {p.name || "（未填写项目名称）"}
                              </button>
                              <div className="text-xs text-muted-foreground mt-1">
                                {p.historical ? "历史项目" : p.code}
                                {!p.historical && p.description
                                  ? ` · ${p.description}`
                                  : ""}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <div className="w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center text-xs font-medium text-primary">
                                  {(p.owner_name || "?").slice(0, 1)}
                                </div>
                                <span>{p.owner_name || "—"}</span>
                              </div>
                            </td>
                            <td className="px-4 py-3">{p.department}</td>
                            <td className="px-4 py-3">
                              <div className="text-foreground">
                                {[p.starts_on, p.ends_on]
                                  .filter(Boolean)
                                  .join(" 至 ") || "—"}
                              </div>
                              <div className="text-xs text-muted-foreground mt-1">
                                {p.location}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <Badge
                                variant={statusVariants[p.status] ?? "draft"}
                              >
                                {p.status}
                              </Badge>
                              <div className="text-xs text-muted-foreground mt-1">
                                {
                                  (
                                    {
                                      draft: "立项草稿",
                                      pending: "待立项审核",
                                      approved: "立项通过",
                                      returned: "立项退回",
                                    } as Record<string, string>
                                  )[p.approval || ""]
                                }
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap gap-2">
                                <Button
                                  variant="link"
                                  size="sm"
                                  onClick={() => openProject(p)}
                                >
                                  详情
                                </Button>
                                {!p.historical && (
                                  <>
                                    <Button
                                      variant="link"
                                      size="sm"
                                      onClick={() =>
                                        onNavigate(
                                          `/projects/${p.id}?tab=recruit`,
                                        )
                                      }
                                    >
                                      成员
                                    </Button>
                                    <Button
                                      variant="link"
                                      size="sm"
                                      onClick={() =>
                                        onNavigate(`/hours?project=${p.id}`)
                                      }
                                    >
                                      时长
                                    </Button>
                                    <Button
                                      variant="link"
                                      size="sm"
                                      onClick={() =>
                                        onNavigate(`/materials?project=${p.id}`)
                                      }
                                    >
                                      材料
                                    </Button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
                <div className="projects-card-list" role="list">
                  {data.items.map((p) => (
                    <article
                      className="projects-card-row"
                      role="listitem"
                      key={p.id}
                    >
                      <div className="projects-card-head">
                        <div>
                          <button
                            className="projects-card-title"
                            onClick={() => openProject(p)}
                          >
                            {p.name || "（未填写项目名称）"}
                          </button>
                          <p className="projects-card-meta">
                            {p.historical ? "历史项目" : p.code} ·{" "}
                            {p.department}
                          </p>
                        </div>
                        <Badge variant={statusVariants[p.status] ?? "draft"}>
                          {p.status}
                        </Badge>
                      </div>
                      <dl className="projects-card-details">
                        <div>
                          <dt>负责人</dt>
                          <dd>{p.owner_name || "—"}</dd>
                        </div>
                        <div>
                          <dt>活动时间</dt>
                          <dd>
                            {[p.starts_on, p.ends_on]
                              .filter(Boolean)
                              .join(" 至 ") || "—"}
                          </dd>
                        </div>
                        <div>
                          <dt>活动地点</dt>
                          <dd>{p.location || "—"}</dd>
                        </div>
                      </dl>
                      <div className="projects-card-actions">
                        <button type="button" onClick={() => openProject(p)}>
                          详情
                        </button>
                        {!p.historical && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                onNavigate(`/projects/${p.id}?tab=recruit`)
                              }
                            >
                              成员
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onNavigate(`/hours?project=${p.id}`)
                              }
                            >
                              时长
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onNavigate(`/materials?project=${p.id}`)
                              }
                            >
                              材料
                            </button>
                          </>
                        )}
                      </div>
                    </article>
                  ))}
                </div>

                {/* Pagination */}
                <div className="flex items-center justify-between pt-4">
                  <span className="text-sm text-muted-foreground">
                    第 {(page - 1) * data.page_size + 1}–
                    {Math.min(page * data.page_size, data.total)} 条，共{" "}
                    {data.total} 条
                  </span>
                  <div className="flex items-center gap-4">
                    <Button
                      variant="secondary"
                      disabled={page <= 1 || loading}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      上一页
                    </Button>
                    <span className="text-sm text-muted-foreground tabular-nums">
                      {page} / {totalPages}
                    </span>
                    <Button
                      variant="secondary"
                      disabled={page >= totalPages || loading}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      下一页
                    </Button>
                  </div>
                </div>
              </>
            ) : (
              <div className="text-center py-16">
                <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-muted text-muted-foreground mb-4">
                  📁
                </div>
                <h3 className="text-lg font-semibold text-foreground mb-2">
                  {data?.summary?.project_count
                    ? "没有符合条件的项目"
                    : "从第一个志愿服务项目开始"}
                </h3>
                <p className="text-muted-foreground mb-6">
                  {data?.summary?.project_count
                    ? "试试调整筛选条件，或切换到全部项目。"
                    : "新建立项，记录服务安排，开始后续筹备。"}
                </p>
                {!data?.summary?.project_count && (
                  <Button
                    variant="primary"
                    disabled={!canCreate}
                    onClick={() => setCreating(true)}
                  >
                    <svg
                      className="w-4 h-4"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <line x1="12" y1="5" x2="12" y2="19" />
                      <line x1="5" y1="12" x2="19" y2="12" />
                    </svg>
                    新建项目
                  </Button>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Footer */}
      </div>

      {/* Create Project Dialog */}
      {creating && (
        <Dialog
          open={creating}
          onClose={() => !saving && setCreating(false)}
          title="新建志愿服务项目"
          description="先填写基础信息，项目将以「立项」状态保存。负责人为当前账号。"
          size="lg"
        >
          <form onSubmit={createProject} className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              {fields.map((f) => (
                <div key={f.key} className={f.full ? "col-span-2" : ""}>
                  <Input
                    label={`${f.label} *`}
                    name={f.key}
                    required
                    maxLength={f.max}
                    type={f.type || "text"}
                    value={form[f.key]}
                    disabled={saving}
                    onChange={(e) =>
                      setForm({ ...form, [f.key]: e.target.value })
                    }
                  />
                </div>
              ))}
              <div className="col-span-2">
                <label className="block text-sm font-medium text-foreground mb-2">
                  项目描述（选填）
                </label>
                <textarea
                  name="description"
                  maxLength={2000}
                  value={form.description}
                  disabled={saving}
                  rows={4}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-input border border-input-border rounded-md text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50 disabled:cursor-not-allowed resize-none"
                />
              </div>
            </div>

            {formError && <Alert variant="error">{formError}</Alert>}

            <div className="flex gap-3 justify-end">
              <Button
                type="button"
                variant="ghost"
                disabled={saving}
                onClick={() => setCreating(false)}
              >
                取消
              </Button>
              <Button type="submit" variant="primary" isLoading={saving}>
                创建项目
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </WorkspaceShell>
  );
}
