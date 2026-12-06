"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ClipboardCopy, History, KeyRound, Loader2, Plus, Save, ShieldCheck, Trash2, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDate, formatDateTime } from "@/lib/format";
import {
  createStaffAction,
  deleteRoleAction,
  deleteStaffAction,
  resetStaffPasswordAction,
  saveRoleAction,
  updateStaffAction,
} from "@/lib/admin/actions/users";
import type { PermissionRow, RoleRow, StaffRow, UsersPageData } from "@/lib/admin/queries/users";

/* ─────────────────────────── staff management ─────────────────────────── */

export function StaffManager({ users, roles, canManage, supabaseAdminConfigured }: { users: StaffRow[]; roles: RoleRow[]; canManage: boolean; supabaseAdminConfigured: boolean }) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", email: "", phone: "", roleId: "", password: "" });
  const [tempPassword, setTempPassword] = useState<{ email: string; password: string } | null>(null);
  const [, startTransition] = useTransition();

  const refresh = () => startTransition(() => router.refresh());

  async function handleCreate() {
    if (!form.name.trim() || !form.email.trim() || !form.roleId) {
      toast.error("নাম, ইমেইল ও রোল দিন।");
      return;
    }
    setBusy("create");
    const result = await createStaffAction({
      name: form.name,
      email: form.email,
      phone: form.phone || undefined,
      roleId: form.roleId,
      password: form.password || undefined,
    });
    if (result.ok) {
      toast.success(result.message ?? "স্টাফ তৈরি হয়েছে");
      if (result.tempPassword) {
        setTempPassword({ email: form.email, password: result.tempPassword });
      }
      setCreateOpen(false);
      setForm({ name: "", email: "", phone: "", roleId: "", password: "" });
      refresh();
    } else {
      toast.error(result.error);
    }
    setBusy(null);
  }

  async function handleToggle(user: StaffRow) {
    setBusy(user.id);
    const result = await updateStaffAction({ id: user.id, isActive: !user.isActive });
    result.ok ? toast.success(result.message ?? "আপডেট") : toast.error(result.error);
    if (result.ok) refresh();
    setBusy(null);
  }

  async function handleRole(user: StaffRow, roleId: string) {
    setBusy(user.id);
    const result = await updateStaffAction({ id: user.id, roleId });
    result.ok ? toast.success(result.message ?? "রোল আপডেট") : toast.error(result.error);
    if (result.ok) refresh();
    setBusy(null);
  }

  async function handleReset(user: StaffRow) {
    setBusy(`${user.id}-reset`);
    const result = await resetStaffPasswordAction(user.id);
    if (result.ok && result.tempPassword) {
      setTempPassword({ email: user.email, password: result.tempPassword });
      toast.success(result.message ?? "রিসেট হয়েছে");
    } else {
      toast.error(result.error);
    }
    setBusy(null);
  }

  async function handleDelete(user: StaffRow) {
    setBusy(user.id);
    const result = await deleteStaffAction(user.id);
    result.ok ? toast.success(result.message ?? "ডিলিট") : toast.error(result.error);
    if (result.ok) refresh();
    setBusy(null);
  }

  return (
    <Card className="border-cream-200">
      <CardHeader className="flex-row items-center justify-between pb-3">
        <div>
          <CardTitle className="flex items-center gap-1.5 text-sm font-bold">
            <Users className="h-4 w-4 text-forest-600" />
            স্টাফ ইউজার ({users.length})
          </CardTitle>
          <CardDescription className="text-[11px]">
            {supabaseAdminConfigured
              ? "Supabase Admin API সংযুক্ত — তৈরি সাথে সাথে অ্যাকাউন্ট খুলে যাবে।"
              : "Supabase service key নেই — স্টাফ DB-only তৈরি হবে (লগইনের জন্য Supabase Auth লাগবে)।"}
          </CardDescription>
        </div>
        {canManage && (
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="gap-1.5">
                <UserPlus className="h-3.5 w-3.5" /> নতুন স্টাফ
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>নতুন স্টাফ ইউজার</DialogTitle>
                <DialogDescription>
                  {supabaseAdminConfigured ? "ইমেইল+পাসওয়ার্ড দিয়ে Supabase Auth অ্যাকাউন্ট তৈরি হবে।" : "DB-only ইউজার তৈরি হবে — ইনভাইটে Supabase service key দরকার।"}
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-3 py-2">
                <div className="space-y-1">
                  <Label className="text-xs">নাম</Label>
                  <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="h-8" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">ইমেইল</Label>
                    <Input type="email" value={form.email} dir="ltr" onChange={(e) => setForm({ ...form, email: e.target.value })} className="h-8 text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">ফোন (ঐচ্ছিক)</Label>
                    <Input value={form.phone} dir="ltr" placeholder="01XXXXXXXXX" onChange={(e) => setForm({ ...form, phone: e.target.value })} className="h-8 text-xs" />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">রোল</Label>
                  <Select value={form.roleId} onValueChange={(v) => setForm({ ...form, roleId: v })}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="রোল নির্বাচন" /></SelectTrigger>
                    <SelectContent>
                      {roles.map((r) => (
                        <SelectItem key={r.id} value={r.id}>
                          {r.nameBn ?? r.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">পাসওয়ার্ড (খালি = অটো-জেনারেট)</Label>
                  <Input type="text" value={form.password} dir="ltr" onChange={(e) => setForm({ ...form, password: e.target.value })} className="h-8 text-xs font-mono" />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" size="sm" onClick={() => setCreateOpen(false)}>বাতিল</Button>
                <Button size="sm" onClick={() => void handleCreate()} disabled={busy === "create"}>
                  {busy === "create" && <Loader2 className="h-3.5 w-3.5 animate-spin" />} তৈরি করুন
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </CardHeader>
      <CardContent className="p-0">
        <Dialog open={Boolean(tempPassword)} onOpenChange={(open) => !open && setTempPassword(null)}>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle>সাময়িক পাসওয়ার্ড</DialogTitle>
              <DialogDescription>
                <span className="font-semibold" dir="ltr">{tempPassword?.email}</span> — একবার কপি করে রাখুন; পরে আর দেখা যাবে না।
              </DialogDescription>
            </DialogHeader>
            <div className="flex items-center gap-2 rounded-lg border border-cream-200 bg-cream-50 px-3 py-2.5">
              <code className="flex-1 font-mono text-sm font-bold" dir="ltr">{tempPassword?.password}</code>
              <Button variant="outline" size="iconSm" onClick={() => void navigator.clipboard.writeText(tempPassword?.password ?? "")}>
                <ClipboardCopy className="h-3.5 w-3.5" />
              </Button>
            </div>
            <DialogFooter>
              <Button size="sm" onClick={() => setTempPassword(null)}>ঠিক আছে</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Table>
          <TableHeader>
            <TableRow className="bg-cream-50">
              <TableHead className="text-xs">স্টাফ</TableHead>
              <TableHead className="text-xs">রোল</TableHead>
              <TableHead className="text-xs">অ্যাকাউন্ট</TableHead>
              <TableHead className="text-center text-xs">লগইন</TableHead>
              <TableHead className="text-center text-xs">স্ট্যাটাস</TableHead>
              {canManage && <TableHead className="text-right text-xs">অ্যাকশন</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((user) => (
              <TableRow key={user.id}>
                <TableCell>
                  <p className="text-[13px] font-semibold">{user.name}</p>
                  <p className="text-[11px] text-muted-foreground" dir="ltr">{user.email}</p>
                  {user.phone && <p className="text-[10px] text-muted-foreground" dir="ltr">{user.phone}</p>}
                </TableCell>
                <TableCell>
                  {canManage ? (
                    <Select value={user.role.id} onValueChange={(v) => void handleRole(user, v)} disabled={busy !== null}>
                      <SelectTrigger className="h-7 w-[150px] text-[11px]"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {roles.map((r) => (
                          <SelectItem key={r.id} value={r.id}>{r.nameBn ?? r.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Badge variant="outline" className="font-normal text-[11px]">{user.role.nameBn ?? user.role.name}</Badge>
                  )}
                </TableCell>
                <TableCell className="text-[11px]">
                  {user.supabaseLinked ? (
                    <Badge variant="success" className="font-normal">Supabase লিংকড</Badge>
                  ) : (
                    <Badge variant="warning" className="font-normal">DB-only</Badge>
                  )}
                </TableCell>
                <TableCell className="text-center text-[11px] text-muted-foreground">
                  {user.lastLoginAt ? formatDate(user.lastLoginAt) : "কখনো নেই"}
                  <p className="text-[10px]">{user.activityCount} লগ</p>
                </TableCell>
                <TableCell className="text-center">
                  <Switch checked={user.isActive} disabled={!canManage || busy !== null} onCheckedChange={() => void handleToggle(user)} />
                </TableCell>
                {canManage && (
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="outline"
                        size="iconSm"
                        title="পাসওয়ার্ড রিসেট"
                        disabled={busy !== null || !user.supabaseLinked || !supabaseAdminConfigured}
                        onClick={() => void handleReset(user)}
                      >
                        {busy === `${user.id}-reset` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
                      </Button>
                      <Button
                        variant="outline"
                        size="iconSm"
                        title="ডিলিট (DB-only)"
                        disabled={busy !== null || user.supabaseLinked}
                        className="border-terracotta-200 text-terracotta-700 hover:bg-terracotta-100"
                        onClick={() => void handleDelete(user)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

/* ───────────────────────── roles & permission matrix ───────────────────── */

export function RolesPermissionMatrix({ roles, permissions, canManage }: { roles: RoleRow[]; permissions: PermissionRow[]; canManage: boolean }) {
  const router = useRouter();
  const [selected, setSelected] = useState<RoleRow | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", nameBn: "", description: "" });
  const [keys, setKeys] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();

  const modules = useMemo(() => {
    const map = new Map<string, PermissionRow[]>();
    for (const p of permissions) {
      const list = map.get(p.module) ?? [];
      list.push(p);
      map.set(p.module, list);
    }
    return [...map.entries()];
  }, [permissions]);

  const MODULE_LABELS: Record<string, string> = {
    products: "পণ্য ও ক্যাটালগ",
    inventory: "ইনভেন্টরি",
    orders: "অর্ডার",
    pos: "POS",
    customers: "কাস্টমার",
    marketing: "মার্কেটিং",
    couriers: "কুরিয়ার",
    payments: "পেমেন্ট",
    reports: "রিপোর্ট",
    settings: "সেটিংস",
    users: "স্টাফ ও রোল",
    tracking: "ট্র্যাকিং লগ",
  };

  function openEdit(role: RoleRow) {
    setSelected(role);
    setForm({ name: role.name, nameBn: role.nameBn ?? "", description: role.description ?? "" });
    setKeys(new Set(role.permissionKeys));
    setOpen(true);
  }

  function openCreate() {
    setSelected(null);
    setForm({ name: "", nameBn: "", description: "" });
    setKeys(new Set());
    setOpen(true);
  }

  const toggleKey = (key: string) =>
    setKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  async function handleSave() {
    setBusy(true);
    const result = await saveRoleAction({
      id: selected?.id,
      name: form.name,
      nameBn: form.nameBn,
      description: form.description,
      permissionKeys: [...keys],
    });
    result.ok ? toast.success(result.message ?? "সংরক্ষিত") : toast.error(result.error);
    if (result.ok) {
      setOpen(false);
      startTransition(() => router.refresh());
    }
    setBusy(false);
  }

  async function handleDelete(role: RoleRow) {
    const result = await deleteRoleAction(role.id);
    result.ok ? toast.success(result.message ?? "ডিলিট") : toast.error(result.error);
    if (result.ok) startTransition(() => router.refresh());
  }

  return (
    <Card className="border-cream-200">
      <CardHeader className="flex-row items-center justify-between pb-3">
        <div>
          <CardTitle className="flex items-center gap-1.5 text-sm font-bold">
            <ShieldCheck className="h-4 w-4 text-forest-600" />
            রোল ও পারমিশন ম্যাট্রিক্স ({roles.length} রোল)
          </CardTitle>
          <CardDescription className="text-[11px]">গ্র্যানুলার RBAC — প্রতি রোলে মডিউল-ভিত্তিক পারমিশন</CardDescription>
        </div>
        {canManage && (
          <Button size="sm" className="gap-1.5" onClick={openCreate}>
            <Plus className="h-3.5 w-3.5" /> নতুন রোল
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3 p-4 pt-0">
        <div className="overflow-x-auto rounded-lg border border-cream-100">
          <Table>
            <TableHeader>
              <TableRow className="bg-cream-50">
                <TableHead className="text-xs">রোল</TableHead>
                <TableHead className="text-center text-xs">স্টাফ</TableHead>
                <TableHead className="text-center text-xs">পারমিশন</TableHead>
                <TableHead className="text-xs">সামারি</TableHead>
                {canManage && <TableHead className="text-right text-xs">অ্যাকশন</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {roles.map((role) => (
                <TableRow key={role.id}>
                  <TableCell>
                    <p className="text-[13px] font-semibold">{role.nameBn ?? role.name}</p>
                    <p className="font-mono text-[10px] text-muted-foreground" dir="ltr">{role.name}</p>
                  </TableCell>
                  <TableCell className="text-center">{role.userCount}</TableCell>
                  <TableCell className="text-center">
                    {role.isSystem ? (
                      <Badge variant="success" className="font-normal">সব (সিস্টেম)</Badge>
                    ) : (
                      <Badge variant="outline" className="font-normal">{role.permissionKeys.length}</Badge>
                    )}
                  </TableCell>
                  <TableCell className="max-w-[240px] truncate text-[11px] text-muted-foreground">{role.description ?? "—"}</TableCell>
                  {canManage && (
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="outline" size="sm" className="h-7 px-2 text-[11px]" onClick={() => openEdit(role)}>
                          সম্পাদনা
                        </Button>
                        {!role.isSystem && role.userCount === 0 && (
                          <Button
                            variant="outline"
                            size="iconSm"
                            className="border-terracotta-200 text-terracotta-700 hover:bg-terracotta-100"
                            onClick={() => void handleDelete(role)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        {/* compact matrix overview */}
        <div className="overflow-x-auto rounded-lg border border-cream-100">
          <Table>
            <TableHeader>
              <TableRow className="bg-cream-50">
                <TableHead className="text-xs">মডিউল</TableHead>
                {roles.map((r) => (
                  <TableHead key={r.id} className="text-center text-[10px]">{r.nameBn ?? r.name}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {modules.map(([module, perms]) => (
                <TableRow key={module}>
                  <TableCell className="text-[12px] font-medium">{MODULE_LABELS[module] ?? module}</TableCell>
                  {roles.map((r) => {
                    const covered = r.isSystem
                      ? true
                      : perms.every((p) => r.permissionKeys.includes(p.key));
                    return (
                      <TableCell key={r.id} className="text-center">
                        {covered ? (
                          <span className="inline-block h-2.5 w-2.5 rounded-full bg-forest-600" title="পূর্ণ অ্যাক্সেস" />
                        ) : perms.some((p) => r.permissionKeys.includes(p.key)) ? (
                          <span className="inline-block h-2.5 w-2.5 rounded-full bg-gold-500" title="আংশিক" />
                        ) : (
                          <span className="inline-block h-2.5 w-2.5 rounded-full bg-cream-300" title="নেই" />
                        )}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        {/* edit/create dialog */}
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>{selected ? `${selected.nameBn ?? selected.name} সম্পাদনা` : "নতুন রোল"}</DialogTitle>
              <DialogDescription>প্রতি মডিউলে read/write/manage পারমিশন টগল করুন।</DialogDescription>
            </DialogHeader>
            <div className="max-h-[62vh] space-y-3 overflow-y-auto py-1">
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">রোল নাম (CODE)</Label>
                  <Input value={form.name} dir="ltr" placeholder="WAREHOUSE_LEAD" disabled={selected?.isSystem} className="h-8 text-xs font-mono" onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">বাংলা নাম</Label>
                  <Input value={form.nameBn} className="h-8 text-xs" onChange={(e) => setForm({ ...form, nameBn: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">বর্ণনা</Label>
                  <Input value={form.description} className="h-8 text-xs" onChange={(e) => setForm({ ...form, description: e.target.value })} />
                </div>
              </div>
              {selected?.isSystem && (
                <p className="rounded-md bg-gold-50 px-3 py-2 text-[11px] text-gold-900">
                  সিস্টেম রোল (SUPER_ADMIN) — সব পারমিশন বাই-ডিফল্ট, নাম/পারমিশন পরিবর্তনযোগ্য নয়।
                </p>
              )}
              <div className="space-y-2">
                {modules.map(([module, perms]) => (
                  <div key={module} className="rounded-lg border border-cream-100 px-3 py-2.5">
                    <p className="mb-1.5 text-xs font-semibold">{MODULE_LABELS[module] ?? module}</p>
                    <div className="grid gap-1.5 sm:grid-cols-3">
                      {perms.map((p) => (
                        <label key={p.key} className="flex items-center gap-1.5 text-[11px]">
                          <Checkbox
                            checked={selected?.isSystem ? true : keys.has(p.key)}
                            disabled={selected?.isSystem || !canManage}
                            onCheckedChange={() => toggleKey(p.key)}
                          />
                          <span className="truncate">{p.nameBn ?? p.key}</span>
                          <span className="ml-auto font-mono text-[9px] text-muted-foreground" dir="ltr">{p.action}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" size="sm" onClick={() => setOpen(false)}>বাতিল</Button>
              <Button size="sm" className="gap-1.5" onClick={() => void handleSave()} disabled={busy || selected?.isSystem}>
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <Save className="h-3.5 w-3.5" /> সংরক্ষণ
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}

/* ─────────────────────────── activity log viewer ─────────────────────── */

export function ActivityLogViewer({ logs }: { logs: UsersPageData["activity"] }) {
  const [moduleFilter, setModuleFilter] = useState<string>("all");
  const modules = useMemo(() => [...new Set(logs.map((l) => l.module))], [logs]);
  const filtered = moduleFilter === "all" ? logs : logs.filter((l) => l.module === moduleFilter);

  return (
    <Card className="border-cream-200">
      <CardHeader className="flex-row items-center justify-between pb-3">
        <div>
          <CardTitle className="flex items-center gap-1.5 text-sm font-bold">
            <History className="h-4 w-4 text-forest-600" />
            অ্যাডমিন অ্যাক্টিভিটি লগ (সর্বশেষ {logs.length})
          </CardTitle>
          <CardDescription className="text-[11px]">সব স্টাফ অ্যাকশনের অডিট ট্রেইল</CardDescription>
        </div>
        <Select value={moduleFilter} onValueChange={setModuleFilter}>
          <SelectTrigger className="h-8 w-[160px] text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">সব মডিউল</SelectItem>
            {modules.map((m) => (
              <SelectItem key={m} value={m}>{m}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent className="p-0">
        <div className="max-h-[420px] overflow-y-auto">
          <Table>
            <TableHeader className="sticky top-0 bg-cream-50">
              <TableRow>
                <TableHead className="text-xs">সময়</TableHead>
                <TableHead className="text-xs">স্টাফ</TableHead>
                <TableHead className="text-xs">অ্যাকশন</TableHead>
                <TableHead className="text-xs">বর্ণনা</TableHead>
                <TableHead className="text-xs">IP</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((log) => (
                <TableRow key={log.id}>
                  <TableCell className="whitespace-nowrap text-[11px] text-muted-foreground">{formatDateTime(log.createdAt)}</TableCell>
                  <TableCell className="text-[12px] font-medium">{log.userName ?? "সিস্টেম"}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="font-mono text-[10px] font-normal" dir="ltr">{log.action}</Badge>
                    <p className="mt-0.5 text-[10px] text-muted-foreground">{log.module}</p>
                  </TableCell>
                  <TableCell className="max-w-[320px] text-[12px]">{log.description ?? "—"}</TableCell>
                  <TableCell className="font-mono text-[10px] text-muted-foreground" dir="ltr">{log.ipAddress ?? "—"}</TableCell>
                </TableRow>
              ))}
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-sm text-muted-foreground">লগ নেই।</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

/* ─────────────────────────────── page tabs ─────────────────────────────── */

export function UsersPageClient({ data, canManage }: { data: UsersPageData; canManage: boolean }) {
  return (
    <Tabs defaultValue="staff" className="space-y-4">
      <TabsList className="grid w-full grid-cols-3 sm:w-auto sm:inline-grid">
        <TabsTrigger value="staff" className="text-xs">স্টাফ ইউজার</TabsTrigger>
        <TabsTrigger value="roles" className="text-xs">রোল ও পারমিশন</TabsTrigger>
        <TabsTrigger value="activity" className="text-xs">অ্যাক্টিভিটি লগ</TabsTrigger>
      </TabsList>
      <TabsContent value="staff">
        <StaffManager users={data.users} roles={data.roles} canManage={canManage} supabaseAdminConfigured={data.supabaseAdminConfigured} />
      </TabsContent>
      <TabsContent value="roles">
        <RolesPermissionMatrix roles={data.roles} permissions={data.permissions} canManage={canManage} />
      </TabsContent>
      <TabsContent value="activity">
        <ActivityLogViewer logs={data.activity} />
      </TabsContent>
    </Tabs>
  );
}
