import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Cog,
  ImagePlus,
  PackageOpen,
  Pencil,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  MACHINE_GROUP_META,
  MACHINE_GROUP_ORDER,
  MIXED_FOOD_MACHINE_ID,
  resolveServiceMachineId,
  slugifyMachineId,
} from '../data/machines';
import { isToolService } from '../lib/format';
import { compressImageToDataUrl } from '../lib/image';
import { uploadImageToSupabaseStorage } from '../lib/supabaseClient';
import { getSupabaseAccessToken } from '../lib/supabaseSdk';
import { saveProductionMachines } from '../lib/supabaseStore';
import type {
  MachineGroup,
  ProductionMachine,
  ServicePackage,
} from '../types/store';
import { SafeImage } from './SafeImage';

interface AdminMachinesTabProps {
  machines: ProductionMachine[];
  services: ServicePackage[];
  serviceMachineMap: Record<string, string>;
  onMachinesChanged: (next: ProductionMachine[]) => void;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

type GroupFilter = 'all' | MachineGroup | 'with_products' | 'empty';

interface MachineFormState {
  id: string;
  nameVi: string;
  nameEn: string;
  group: MachineGroup;
  unlockLevel: string;
  imageUrl: string;
  active: boolean;
  productsText: string;
}

const EMPTY_FORM: MachineFormState = {
  id: '',
  nameVi: '',
  nameEn: '',
  group: 'food',
  unlockLevel: '',
  imageUrl: '',
  active: true,
  productsText: '',
};

export function AdminMachinesTab({
  machines,
  services,
  serviceMachineMap,
  onMachinesChanged,
  onNotice,
  onError,
}: AdminMachinesTabProps) {
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<MachineFormState>(EMPTY_FORM);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [saving, setSaving] = useState(false);
  const [quickRenameId, setQuickRenameId] = useState<string | null>(null);
  const [quickRenameVi, setQuickRenameVi] = useState('');
  const [quickRenameEn, setQuickRenameEn] = useState('');
  const [savingRenameId, setSavingRenameId] = useState<string | null>(null);

  const foodServices = useMemo(
    () => services.filter((s) => s.category === 'food' && !isToolService(s)),
    [services]
  );

  const machineIdSet = useMemo(() => new Set(machines.map((m) => m.id)), [machines]);

  const audit = useMemo(() => {
    const byMachine = new Map<string, ServicePackage[]>();
    const mixedServices: ServicePackage[] = [];
    const unassignedServices: ServicePackage[] = [];

    for (const svc of foodServices) {
      const mid = resolveServiceMachineId(svc, serviceMachineMap);
      if (mid === MIXED_FOOD_MACHINE_ID) {
        mixedServices.push(svc);
      } else if (mid && machineIdSet.has(mid)) {
        const list = byMachine.get(mid) ?? [];
        list.push(svc);
        byMachine.set(mid, list);
      } else {
        unassignedServices.push(svc);
      }
    }

    const machinesWithProducts = machines.filter((m) => (byMachine.get(m.id)?.length ?? 0) > 0);
    const machinesWithoutProducts = machines.filter((m) => (byMachine.get(m.id)?.length ?? 0) === 0);
    const categorizedCount = mixedServices.length + (foodServices.length - mixedServices.length - unassignedServices.length);

    return {
      byMachine,
      mixedServices,
      unassignedServices,
      machinesWithProducts,
      machinesWithoutProducts,
      categorizedCount,
    };
  }, [foodServices, machines, machineIdSet, serviceMachineMap]);

  const groupCounts = useMemo(() => {
    const counts: Record<MachineGroup, number> = {
      food: 0,
      jewelry: 0,
      smelter: 0,
      ingredients: 0,
    };
    for (const m of machines) {
      counts[m.group] = (counts[m.group] ?? 0) + 1;
    }
    return counts;
  }, [machines]);

  const filteredMachines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return machines
      .filter((m) => {
        const shopCount = audit.byMachine.get(m.id)?.length ?? 0;
        if (groupFilter === 'with_products' && shopCount === 0) return false;
        if (groupFilter === 'empty' && shopCount > 0) return false;
        if (
          groupFilter !== 'all' &&
          groupFilter !== 'with_products' &&
          groupFilter !== 'empty' &&
          m.group !== groupFilter
        ) {
          return false;
        }
        if (!q) return true;
        const productText = m.products.map((p) => p.name).join(' ');
        return `${m.id} ${m.nameVi} ${m.nameEn} ${productText}`.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const lvA = a.unlockLevel ?? Number.MAX_SAFE_INTEGER;
        const lvB = b.unlockLevel ?? Number.MAX_SAFE_INTEGER;
        if (lvA !== lvB) return lvA - lvB;
        return a.nameVi.localeCompare(b.nameVi, 'vi');
      });
  }, [machines, groupFilter, searchQuery, audit.byMachine]);

  const openCreateForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  };

  const openEditForm = (m: ProductionMachine) => {
    setEditingId(m.id);
    setForm({
      id: m.id,
      nameVi: m.nameVi,
      nameEn: m.nameEn,
      group: m.group,
      unlockLevel: m.unlockLevel ? String(m.unlockLevel) : '',
      imageUrl: m.imageUrl ?? '',
      active: m.active !== false,
      productsText: m.products.map((p) => p.name).join('\n'),
    });
    setShowForm(true);
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, {
        maxWidth: 640,
        maxBytes: 300_000,
        preferWebP: true,
      });
      const idToken = await getSupabaseAccessToken();
      const { url } = await uploadImageToSupabaseStorage({
        firebaseIdToken: idToken,
        dataUrl,
        folder: 'services',
        fileNamePrefix: `machine-${form.id || form.nameEn || 'item'}`,
      });
      setForm((prev) => ({ ...prev, imageUrl: url }));
      onNotice('Đã tải ảnh máy sản xuất lên.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Không thể tải ảnh máy.');
    } finally {
      setUploadingImg(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanVi = form.nameVi.trim();
    const cleanEn = form.nameEn.trim() || cleanVi;
    if (!cleanVi) {
      onError('Vui lòng nhập tên tiếng Việt cho máy.');
      return;
    }

    const nextId = editingId ?? (slugifyMachineId(form.id.trim() || cleanEn) || `machine-${Date.now()}`);
    if (!editingId && machines.some((m) => m.id === nextId)) {
      onError(`Mã máy "${nextId}" đã tồn tại. Vui lòng chọn mã khác để tránh trùng lặp.`);
      return;
    }

    const parsedLevel = form.unlockLevel.trim() ? Number(form.unlockLevel.trim()) : undefined;
    const productLines = form.productsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    const existingMachine = editingId ? machines.find((m) => m.id === editingId) : undefined;
    const nextProducts = productLines.map((name, idx) => {
      const prev = existingMachine?.products.find((p) => p.name.toLowerCase() === name.toLowerCase());
      return {
        id: prev?.id ?? `${nextId}-item-${idx + 1}`,
        name,
        ...(prev?.imageUrl ? { imageUrl: prev.imageUrl } : {}),
      };
    });

    const record: ProductionMachine = {
      id: nextId,
      nameVi: cleanVi,
      nameEn: cleanEn,
      group: form.group,
      unlockLevel:
        parsedLevel && Number.isFinite(parsedLevel) && parsedLevel > 0
          ? Math.round(parsedLevel)
          : undefined,
      imageUrl: form.imageUrl.trim(),
      active: form.active,
      products: nextProducts,
    };

    const nextList = editingId
      ? machines.map((m) => (m.id === editingId ? record : m))
      : [...machines, record];

    setSaving(true);
    try {
      const saved = await saveProductionMachines(nextList);
      onMachinesChanged(saved);
      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      onNotice(editingId ? `Đã cập nhật máy "${cleanVi}".` : `Đã thêm máy mới "${cleanVi}".`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Không thể lưu máy sản xuất.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (machine: ProductionMachine) => {
    const nextList = machines.map((m) =>
      m.id === machine.id ? { ...m, active: !m.active } : m
    );
    try {
      const saved = await saveProductionMachines(nextList);
      onMachinesChanged(saved);
      onNotice(`Đã ${!machine.active ? 'bật' : 'ẩn'} máy "${machine.nameVi}".`);
    } catch {
      onError('Không thể cập nhật trạng thái máy.');
    }
  };

  const startQuickRename = (m: ProductionMachine) => {
    setQuickRenameId(m.id);
    setQuickRenameVi(m.nameVi);
    setQuickRenameEn(m.nameEn);
  };

  const handleSaveQuickRename = async (m: ProductionMachine) => {
    const cleanVi = quickRenameVi.trim();
    const cleanEn = quickRenameEn.trim() || cleanVi;
    if (!cleanVi) {
      onError('Tên máy tiếng Việt không được để trống.');
      return;
    }
    if (cleanVi === m.nameVi && cleanEn === m.nameEn) {
      setQuickRenameId(null);
      return;
    }
    setSavingRenameId(m.id);
    try {
      const nextList = machines.map((item) =>
        item.id === m.id ? { ...item, nameVi: cleanVi, nameEn: cleanEn } : item
      );
      const saved = await saveProductionMachines(nextList);
      onMachinesChanged(saved);
      setQuickRenameId(null);
      onNotice(`Đã đổi tên máy thành "${cleanVi}".`);
    } catch {
      onError('Không thể lưu tên máy.');
    } finally {
      setSavingRenameId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Live audit stats */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <div className="p-3 rounded-xl border border-[#D8E5DA] bg-[#F7FBF8]">
          <p className="text-[11px] font-semibold text-[#4F6357]">Tổng máy (4 nhóm)</p>
          <p className="text-xl font-extrabold text-[#1B5E37] tabular-nums mt-0.5">{machines.length}</p>
        </div>
        <div className="p-3 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]">
          <p className="text-[11px] font-semibold text-[#166534]">Máy có SP trên shop</p>
          <p className="text-xl font-extrabold text-[#166534] tabular-nums mt-0.5">
            {audit.machinesWithProducts.length}
          </p>
        </div>
        <div className="p-3 rounded-xl border border-[#E2E6DF] bg-[#F9FAFB]">
          <p className="text-[11px] font-semibold text-[#4B5563]">Máy chưa có SP</p>
          <p className="text-xl font-extrabold text-[#374151] tabular-nums mt-0.5">
            {audit.machinesWithoutProducts.length}
          </p>
        </div>
        <div className="p-3 rounded-xl border border-[#BAE6FD] bg-[#F0F9FF]">
          <p className="text-[11px] font-semibold text-[#075985]">SP đã phân loại</p>
          <p className="text-xl font-extrabold text-[#075985] tabular-nums mt-0.5">
            {audit.categorizedCount}/{foodServices.length}
          </p>
        </div>
        <div
          className={`p-3 rounded-xl border col-span-2 sm:col-span-1 ${
            audit.unassignedServices.length > 0
              ? 'border-[#FCA5A5] bg-[#FEF2F2]'
              : 'border-[#BBF7D0] bg-[#F0FDF4]'
          }`}
        >
          <p
            className={`text-[11px] font-semibold ${
              audit.unassignedServices.length > 0 ? 'text-[#B91C1C]' : 'text-[#166534]'
            }`}
          >
            SP chưa rõ máy
          </p>
          <p
            className={`text-xl font-extrabold tabular-nums mt-0.5 ${
              audit.unassignedServices.length > 0 ? 'text-[#B91C1C]' : 'text-[#166534]'
            }`}
          >
            {audit.unassignedServices.length}
          </p>
        </div>
      </div>

      {/* Info bar about mixed food & unassigned products */}
      <div className="rounded-xl border border-[#D8E5DA] bg-[#FCFAF3] p-3 text-xs text-[#4F6357] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#B45309] shrink-0" />
          <span>
            Nhóm <strong>Food lộn xộn</strong> ({audit.mixedServices.length} gói) luôn được ghim ở đầu trang Food. Khách hàng chỉ thấy máy có ít nhất 1 sản phẩm đang bán.
          </span>
        </div>
        <button
          type="button"
          onClick={openCreateForm}
          className="inline-flex items-center gap-1.5 px-3.5 h-8 rounded-lg bg-[#1B5E37] text-white font-semibold hover:bg-[#14482a] transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Thêm máy mới</span>
        </button>
      </div>

      {audit.unassignedServices.length > 0 && (
        <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]">
          <p className="font-bold mb-1">
            Sản phẩm chưa xác định máy ({audit.unassignedServices.length}):
          </p>
          <p className="leading-relaxed">
            {audit.unassignedServices.map((s) => s.title).join(' · ')} — hãy mở tab{' '}
            <strong>Dịch vụ</strong>, bấm <strong>Sửa</strong> để chọn máy sản xuất.
          </p>
        </div>
      )}

      {/* Add / Edit Machine Form */}
      {showForm && (
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-[#BFD8C6] bg-[#F7FBF8] p-4 sm:p-5 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#1A2820]">
              {editingId ? `Chỉnh sửa máy: ${form.nameVi}` : 'Thêm máy sản xuất mới'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="p-1 text-[#4F6357] hover:text-[#1A2820] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="block">
              <span className="text-[#4F6357] font-semibold block mb-1">Tên tiếng Việt *</span>
              <input
                required
                value={form.nameVi}
                onChange={(e) => setForm((p) => ({ ...p, nameVi: e.target.value }))}
                placeholder="VD: Máy làm kem"
                className="w-full px-3 py-2 rounded-lg border border-[#D8E5DA] bg-white"
              />
            </label>
            <label className="block">
              <span className="text-[#4F6357] font-semibold block mb-1">Tên tiếng Anh *</span>
              <input
                required
                value={form.nameEn}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((p) => ({
                    ...p,
                    nameEn: val,
                    id: editingId ? p.id : slugifyMachineId(val),
                  }));
                }}
                placeholder="VD: Ice Cream Maker"
                className="w-full px-3 py-2 rounded-lg border border-[#D8E5DA] bg-white"
              />
            </label>
            <label className="block">
              <span className="text-[#4F6357] font-semibold block mb-1">Mã máy duy nhất (ID)</span>
              <input
                value={form.id}
                disabled={Boolean(editingId)}
                onChange={(e) => setForm((p) => ({ ...p, id: slugifyMachineId(e.target.value) }))}
                placeholder="tu-dong-tao"
                className="w-full px-3 py-2 rounded-lg border border-[#D8E5DA] bg-white font-mono disabled:bg-[#F3F4F6] disabled:text-[#6B7280]"
              />
            </label>
            <label className="block">
              <span className="text-[#4F6357] font-semibold block mb-1">Nhóm phân loại</span>
              <select
                value={form.group}
                onChange={(e) => setForm((p) => ({ ...p, group: e.target.value as MachineGroup }))}
                className="w-full px-3 py-2 rounded-lg border border-[#D8E5DA] bg-white"
              >
                {MACHINE_GROUP_ORDER.map((g) => (
                  <option key={g} value={g}>
                    {MACHINE_GROUP_META[g].label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-start">
            <label className="block">
              <span className="text-[#4F6357] font-semibold block mb-1">Level mở khoá</span>
              <input
                type="number"
                min={1}
                value={form.unlockLevel}
                onChange={(e) => setForm((p) => ({ ...p, unlockLevel: e.target.value }))}
                placeholder="VD: 29"
                className="w-full px-3 py-2 rounded-lg border border-[#D8E5DA] bg-white"
              />
            </label>
            <div className="sm:col-span-3 p-3 rounded-xl border border-[#D8E5DA] bg-white flex flex-col sm:flex-row gap-3 items-start sm:items-center">
              <div className="w-24 h-24 rounded-2xl border border-[#E2E6DF] bg-[#FAF7EF] overflow-hidden shrink-0 flex items-center justify-center">
                {form.imageUrl ? (
                  <SafeImage
                    src={form.imageUrl}
                    alt={form.nameVi || 'Ảnh máy'}
                    className="w-full h-full object-contain p-1.5"
                  />
                ) : (
                  <Cog className="w-9 h-9 text-[#9CA3AF]" />
                )}
              </div>
              <div className="flex-1 w-full space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1B5E37] text-white font-semibold cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>{uploadingImg ? 'Đang tải...' : 'Tải ảnh máy'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleUploadImage(e)}
                      className="hidden"
                    />
                  </label>
                  {form.imageUrl && (
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, imageUrl: '' }))}
                      className="px-2.5 py-1.5 rounded-lg border border-[#D8E5DA] text-[#4F6357] hover:text-[#B91C1C] cursor-pointer"
                    >
                      Xoá ảnh
                    </button>
                  )}
                </div>
                <input
                  type="url"
                  value={form.imageUrl.startsWith('data:') ? '' : form.imageUrl}
                  onChange={(e) => setForm((p) => ({ ...p, imageUrl: e.target.value }))}
                  placeholder="Hoặc dán link ảnh máy (https://...)"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#E2E6DF] bg-[#F7F8F5] text-xs"
                />
              </div>
            </div>
          </div>

          <label className="block">
            <span className="text-[#4F6357] font-semibold block mb-1">
              Danh sách sản phẩm máy có thể sản xuất (mỗi dòng 1 món)
            </span>
            <textarea
              rows={4}
              value={form.productsText}
              onChange={(e) => setForm((p) => ({ ...p, productsText: e.target.value }))}
              placeholder="VD:\nChén kem vani (Vanilla Ice Cream)\nKem anh đào (Cherry Popsicle)"
              className="w-full px-3 py-2 rounded-lg border border-[#D8E5DA] bg-white leading-relaxed"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm((p) => ({ ...p, active: e.target.checked }))}
                className="w-4 h-4 accent-[#1B5E37]"
              />
              <span className="font-semibold text-[#1A2820]">Đang hoạt động</span>
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingId(null);
                }}
                className="px-3.5 py-2 rounded-lg border border-[#D8E5DA] bg-white text-[#4F6357] font-semibold cursor-pointer"
              >
                Huỷ
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-[#1B5E37] text-white font-semibold hover:bg-[#14482a] disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Đang lưu...' : editingId ? 'Lưu cập nhật' : 'Thêm máy'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#78857C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm tên máy tiếng Việt, tiếng Anh hoặc tên món..."
            className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#D8E5DA] bg-white text-xs sm:text-sm"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: 'all', label: `Tất cả (${machines.length})` },
              { key: 'food', label: `Food (${groupCounts.food})` },
              { key: 'jewelry', label: `Trang sức (${groupCounts.jewelry})` },
              { key: 'smelter', label: `Thỏi (${groupCounts.smelter})` },
              { key: 'ingredients', label: `Nguyên liệu (${groupCounts.ingredients})` },
              { key: 'with_products', label: `Có SP (${audit.machinesWithProducts.length})` },
              { key: 'empty', label: `Chưa có SP (${audit.machinesWithoutProducts.length})` },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setGroupFilter(item.key)}
              className={`px-2.5 h-8 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                groupFilter === item.key
                  ? 'bg-[#1B5E37] text-white border-[#1B5E37]'
                  : 'bg-white text-[#4F6357] border-[#D8E5DA] hover:bg-[#EDF6F0]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* All Machines Grid */}
      {filteredMachines.length === 0 ? (
        <div className="rounded-xl border border-[#D8E5DA] bg-[#FAF7EF] p-8 text-center text-xs text-[#4F6357]">
          Không tìm thấy máy sản xuất phù hợp.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredMachines.map((m) => {
            const meta = MACHINE_GROUP_META[m.group];
            const linkedProducts = audit.byMachine.get(m.id) ?? [];
            const hasShopProducts = linkedProducts.length > 0;
            return (
              <article
                key={m.id}
                className={`rounded-2xl border p-3.5 flex flex-col gap-2.5 bg-white transition-all ${
                  hasShopProducts
                    ? 'border-[#86EFAC] shadow-[0_6px_18px_-14px_rgba(22,101,52,0.45)]'
                    : 'border-[#E2E6DF]'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border border-[#E6DFD2] bg-[#FAF7EF] overflow-hidden shrink-0 flex items-center justify-center">
                    {m.imageUrl ? (
                      <SafeImage
                        src={m.imageUrl}
                        alt={m.nameVi}
                        className="w-full h-full object-contain p-1.5"
                      />
                    ) : (
                      <Cog className="w-8 h-8 sm:w-9 sm:h-9 text-[#9CA3AF]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span
                        className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-bold ${meta.badgeClass}`}
                      >
                        {meta.shortLabel}
                      </span>
                      {m.unlockLevel && (
                        <span className="text-[10px] font-bold text-[#1B5E37] bg-[#EDF6F0] border border-[#BFD8C6] rounded px-1.5 py-0.5">
                          Lv {m.unlockLevel}
                        </span>
                      )}
                      {hasShopProducts ? (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#166534]">
                          <CheckCircle2 className="w-3 h-3" />
                          {linkedProducts.length} SP
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#6B7280]">
                          <PackageOpen className="w-3 h-3" />
                          Chưa có SP
                        </span>
                      )}
                    </div>
                    {quickRenameId === m.id ? (
                      <div className="space-y-1.5 mt-1">
                        <input
                          type="text"
                          value={quickRenameVi}
                          onChange={(e) => setQuickRenameVi(e.target.value)}
                          placeholder="Tên tiếng Việt"
                          className="w-full px-2 py-1 rounded-md border border-[#BFD8C6] bg-white text-xs font-semibold text-[#1A2820]"
                        />
                        <input
                          type="text"
                          value={quickRenameEn}
                          onChange={(e) => setQuickRenameEn(e.target.value)}
                          placeholder="Tên tiếng Anh"
                          className="w-full px-2 py-1 rounded-md border border-[#E2E6DF] bg-[#FAF7EF] text-[11px] text-[#4F6357]"
                        />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={savingRenameId === m.id}
                            onClick={() => void handleSaveQuickRename(m)}
                            className="inline-flex items-center gap-1 px-2.5 h-6 rounded-md bg-[#1B5E37] text-white text-[10px] font-bold cursor-pointer disabled:opacity-60"
                          >
                            <Check className="w-3 h-3" />
                            <span>{savingRenameId === m.id ? 'Lưu...' : 'Lưu'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setQuickRenameId(null)}
                            className="px-2 h-6 rounded-md border border-[#D8E5DA] bg-white text-[10px] font-semibold text-[#4F6357] cursor-pointer"
                          >
                            Huỷ
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start justify-between gap-1">
                          <h4 className="text-sm font-bold text-[#1A2820] leading-snug line-clamp-2">
                            {m.nameVi}
                          </h4>
                          <button
                            type="button"
                            title="Đổi tên máy nhanh"
                            aria-label={`Đổi tên ${m.nameVi}`}
                            onClick={() => startQuickRename(m)}
                            className="p-1 rounded-md text-[#4F6357] hover:bg-[#EDF6F0] hover:text-[#1B5E37] cursor-pointer shrink-0"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-[11px] text-[#4F6357] truncate">{m.nameEn}</p>
                      </>
                    )}
                  </div>
                </div>

                <div className="text-[11px] text-[#4F6357] bg-[#FAF7EF] rounded-lg px-2.5 py-2 border border-[#ECE8DD]">
                  <p className="font-semibold text-[#1A2820] mb-0.5">
                    Sản xuất được {m.products.length} món:
                  </p>
                  <p className="line-clamp-2 leading-relaxed">
                    {m.products.length > 0
                      ? m.products.map((p) => p.name).join(', ')
                      : 'Chưa cập nhật danh sách món.'}
                  </p>
                </div>

                {hasShopProducts && (
                  <div className="text-[11px] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-2.5 py-1.5 text-[#166534]">
                    <span className="font-bold">Đang bán:</span>{' '}
                    {linkedProducts.map((p) => p.title).join(', ')}
                  </div>
                )}

                <div className="mt-auto pt-1 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggleActive(m)}
                    className={`px-2.5 h-8 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      m.active
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border-slate-300'
                    }`}
                  >
                    {m.active ? 'Hoạt động' : 'Đang ẩn'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditForm(m)}
                    className="inline-flex items-center gap-1 px-3 h-8 rounded-lg bg-[#1B5E37] text-white text-[11px] font-semibold hover:bg-[#14482a] cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Sửa máy</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
