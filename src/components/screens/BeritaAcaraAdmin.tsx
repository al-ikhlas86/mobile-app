// ============================================================
// BERITA ACARA ADMIN — port native. Upload gambar pakai expo-image-picker
// (galeri HP), bukan <input type=file> web. Select kategori/unit pakai
// SimplePicker (RN tidak punya <select>).
// ============================================================
import React, { useState, useEffect, useLayoutEffect } from "react";
import { View, Text, ScrollView, TextInput, Pressable, Image, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import { Plus, Edit2, Trash2, Eye, Upload, CheckCircle, ImageIcon, Send, Save, ArrowLeft, X, Link2 } from "lucide-react-native";
import { api, resolveAvatarUrl } from "../../services/api";
import { getTodayLocal } from "../../utils/formatters";
import { SimplePicker } from "../ui/SimplePicker";
import { getActiveSession, type RoleName } from "../../services/authService";
import { useThemeColors } from "../../context/ThemeContext";
import { PanelGeser, TabRata, Halaman } from "../ui/PanelGeser";
import { GayaRata } from "../ui/GayaRata";
import { PemilihFokus } from "../PemilihFokus";
import { GambarFokus } from "../ui/GambarFokus";
import { bacaFokus, type Fokus } from "../../utils/fokusGambar";
import { segar } from "../../services/simpananData";

// Sistem Katalog (2026-09-14) - katalog data dari api.adminCatalogs().
// Server (routes/beritaAcara.js) TETAP jadi gerbang asli (menolak 403 kalau
// catalog_id di luar user_capabilities-nya, DAN menolak "Semua Katalog"
// utk siapa pun selain admin_it/supervisor) - picker di bawah SEKARANG jg
// dibatasi CLIENT-SIDE sesuai gerbang yang sama (2026-09-15, diminta user:
// "media katalog SD cuma bisa kirim SD, TK cuma TK").
function myAdminMediaCatalogIds(): number[] {
  const session = getActiveSession();
  return (session?.catalogRoles ?? []).filter((r) => r.roleType === "admin_media").map((r) => r.catalogId);
}
// isSupervisorCap (2026-09-21) - Supervisor via capability (role dasar
// tetap Guru/Pegawai) luput dari cek literal role di atas - port pola sama
// dgn perbaikan Keuangan di PresensiAdminTU.tsx.
function isGlobalBeritaAdmin(): boolean {
  const session = getActiveSession();
  // Berita ACARA lintas katalog ("Semua Katalog") hanya Admin IT (server beritaAcara.js adalahAdminIt); Supervisor kini hanya berita keuangan.
  return session?.role === "Admin IT" || (session?.capabilities ?? []).includes("admin_it");
}

type AdminView = "list" | "form";
type Status = "draft" | "terkirim" | "disetujui";
// Dua kategori: acara (kegiatan, Admin Media) dan keuangan (info pembayaran/kenaikan/VA/seragam, Keuangan + Supervisor). Server menjaga haknya per katalog.
type Kategori = "acara" | "keuangan";
const NAMA_KATEGORI: Record<Kategori, string> = { acara: "Berita Acara", keuangan: "Berita Keuangan" };
interface Media { id: number; media_type: "thumbnail" | "activity"; filename: string; url: string; fokus_x?: number | null; fokus_y?: number | null; }
interface LinkItem { id: number; url: string; }
interface BeritaItem {
  id: number; title: string; category: string | null; description: string | null; author_name: string | null;
  activity_date: string | null; catalog_id: number | null; tampil_di_website?: number | boolean; status: Status; created_by_name: string; created_at: string;
  approved_at: string | null; media: Media[]; links: LinkItem[]; kategori?: Kategori; katalog?: Catalog[];
}
interface Catalog { id: number; kode: string; nama: string; }

const CATEGORIES = ["Kegiatan Sekolah", "Prestasi", "Pengumuman", "Pendidikan", "Olahraga", "Seni & Budaya", "Lainnya"];
const CATEGORY_OPTIONS = CATEGORIES.map((c) => ({ value: c, label: c }));

// Sistem Katalog (2026-09-14) - PENGGANTI ALL_UNIT_SCOPES hardcoded (SD/
// TK_PLAYGROUND/ALL) - katalog SEKARANG data, diambil dari
// api.adminCatalogs(), bukan lagi daftar tetap di kode. Pembatasan "Admin
// Media SD cuma boleh pilih SD" yang DULU dicek di sini (client-side,
// berdasar suffix nama role) SEKARANG murni ditegakkan SERVER-side
// (routes/beritaAcara.js - menolak 403 kalau catalog_id di luar
// user_capabilities-nya) - picker di sini menampilkan SEMUA katalog apa
// adanya, submit yang di luar hak akan ditolak jelas oleh server drpd
// disembunyikan diam2 di client.
function StatusBadge({ status }: { status: Status }) {
  const cfg = { disetujui: { label: "Terbit", bg: "bg-green-100 dark:bg-green-900/20", text: "text-green-700 dark:text-green-400" }, draft: { label: "Draft", bg: "bg-amber-100 dark:bg-amber-900/20", text: "text-amber-700 dark:text-amber-400" }, terkirim: { label: "Terkirim", bg: "bg-emerald-100 dark:bg-emerald-900/20", text: "text-emerald-800 dark:text-emerald-400" } }[status];
  return <View className={`px-2 py-0.5 rounded-md ${cfg.bg}`}><Text className={`text-xs font-medium ${cfg.text}`}>{cfg.label}</Text></View>;
}
function formatDate(iso: string) { return new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }); }
function mediaUrl(m: Media) { return resolveAvatarUrl(m.url) ?? undefined; }

export function BeritaAcaraAdmin({ onNavigate }: { onNavigate: (screen: string, params?: Record<string, unknown>) => void; role?: RoleName }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [catalogs, setCatalogs] = useState<Catalog[]>([]);
  const [view, setView] = useState<AdminView>("list");
  const [items, setItems] = useState<BeritaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"all" | Status>("all");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingMedia, setEditingMedia] = useState<Media[]>([]);
  const [editingLinks, setEditingLinks] = useState<LinkItem[]>([]);
  const [newLinkUrl, setNewLinkUrl] = useState("");
  const [linkSaving, setLinkSaving] = useState(false);
  const [formTitle, setFormTitle] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formAuthorName, setFormAuthorName] = useState("");
  const [formCategory, setFormCategory] = useState(CATEGORIES[0]);
  const [formCatalogId, setFormCatalogId] = useState<number | null>(null);
  const [formActivityDate, setFormActivityDate] = useState(getTodayLocal());
  const [formTampilWebsite, setFormTampilWebsite] = useState(true);
  const [kategori, setKategori] = useState<Kategori>("acara");
  const [akses, setAkses] = useState<{ acara: boolean; keuangan: boolean } | null>(null);
  const [formKatalogIds, setFormKatalogIds] = useState<number[]>([]);
  const [formSemuaKatalog, setFormSemuaKatalog] = useState(false);
  const [formSaving, setFormSaving] = useState(false);
  const [formMessage, setFormMessage] = useState("");
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [uploadingActivity, setUploadingActivity] = useState(false);

  const load = async () => {
    await segar("berita", () => api.beritaAcaraList(), (res: any) => { if (res.success) setItems(res.data); setLoading(false); });
  };
  useLayoutEffect(() => {
    void load();
    void segar("berita-akses", () => api.beritaAcaraAkses(), (res: any) => {
      if (!res.success) return;
      setAkses(res.data);
      if (!res.data.acara && res.data.keuangan) setKategori("keuangan"); // hanya boleh menulis berita keuangan
    });
  }, []);
  // Katalog yang boleh dipilih bergantung pada kategori (Admin Media: katalog medianya; Keuangan/Supervisor: katalog keuangannya).
  useLayoutEffect(() => {
    void segar(`berita-katalog:${kategori}`, () => api.beritaAcaraCatalogs(kategori), (res: any) => { if (res.success) setCatalogs(res.data); });
  }, [kategori]);

  function resetForm() {
    setEditingId(null); setEditingMedia([]); setEditingLinks([]); setNewLinkUrl("");
    setFormTitle(""); setFormDescription(""); setFormAuthorName("");
    // Default katalog: "Semua Katalog" (null) HANYA masuk akal utk admin_it/
    // supervisor - admin_media TIDAK BOLEH pilih itu (server menolak 403),
    // jadi default-nya katalog SENDIRI supaya form baru tidak langsung
    // berisi pilihan yang pasti gagal disimpan.
    const myIds = myAdminMediaCatalogIds();
    setFormCategory(CATEGORIES[0]);
    setFormCatalogId(isGlobalBeritaAdmin() ? null : (myIds[0] ?? null));
    setFormActivityDate(getTodayLocal()); setFormTampilWebsite(true); setFormMessage("");
    setFormKatalogIds([]); setFormSemuaKatalog(false);
  }
  function openCreate() { resetForm(); setView("form"); }
  function openEdit(item: BeritaItem) {
    setEditingId(item.id); setEditingMedia(item.media); setEditingLinks(item.links); setNewLinkUrl("");
    setFormTitle(item.title); setFormDescription(item.description ?? ""); setFormAuthorName(item.author_name ?? "");
    setFormCategory(item.category ?? CATEGORIES[0]); setFormCatalogId(item.catalog_id);
    setFormActivityDate(item.activity_date ?? getTodayLocal()); setFormTampilWebsite(Boolean(item.tampil_di_website));
    setFormKatalogIds((item.katalog ?? []).map((k) => k.id)); setFormSemuaKatalog(false);
    setFormMessage(""); setView("form");
  }

  async function saveOrCreate(): Promise<number | null> {
    if (!formTitle.trim()) { setFormMessage("Isi judul dulu."); return null; }
    setFormSaving(true); setFormMessage("");
    if (kategori === "keuangan" && !formSemuaKatalog && formKatalogIds.length === 0) { setFormMessage("Pilih katalog tujuan berita."); setFormSaving(false); return null; }
    // Berita keuangan: tujuan = satu/beberapa katalog (atau semua yang ditautkan), tidak pernah tampil di website. Berita acara: seperti sebelumnya.
    const payload = kategori === "keuangan"
      ? { title: formTitle.trim(), description: formDescription, author_name: formAuthorName.trim(), activity_date: formActivityDate, ...(formSemuaKatalog ? { semua_katalog: true } : { catalog_ids: formKatalogIds }), ...(editingId ? {} : { kategori: "keuangan" as const }) }
      : { title: formTitle.trim(), category: formCategory, description: formDescription, author_name: formAuthorName.trim(), activity_date: formActivityDate, catalog_id: formCatalogId, tampil_di_website: formTampilWebsite, ...(editingId ? {} : { kategori: "acara" as const }) };
    const res = editingId ? await api.beritaAcaraUpdate(editingId, payload) : await api.beritaAcaraCreate(payload);
    setFormSaving(false);
    if (!res.success) { setFormMessage(res.message ?? "Gagal menyimpan."); return null; }
    const id = editingId ?? res.data.id;
    if (!editingId) setEditingId(id);
    load();
    return id;
  }
  async function handleSaveDraft() { const id = await saveOrCreate(); if (id) setFormMessage("Draf tersimpan."); }
  async function handlePublish() {
    const id = await saveOrCreate();
    if (!id) return;
    setFormSaving(true);
    const res = await api.beritaAcaraPublish(id);
    setFormSaving(false);
    if (res.success) { await load(); setView("list"); } else setFormMessage(res.message ?? "Gagal menerbitkan.");
  }
  async function handlePublishFromList(id: number) { const res = await api.beritaAcaraPublish(id); if (res.success) load(); }
  async function handleDelete(id: number) {
    if (confirmDeleteId !== id) { setConfirmDeleteId(id); return; }
    setConfirmDeleteId(null);
    const res = await api.beritaAcaraDelete(id);
    if (res.success) load();
  }

  // Resize sisi klien sebelum upload (2026-09-05, W4C) - server (sharp,
  // imageProcessing.js) SUDAH resize+compress ke WebP, tapi itu terjadi
  // SETELAH file mentah (bisa 8-10MB dari kamera HP) sudah selesai
  // dikirim penuh lewat jaringan - mengecilkan DULU di HP mempercepat
  // TRANSFER-nya, bukan cuma ukuran akhir di server. Lebar target 1600px
  // konsisten dgn resize server (imageProcessing.js). GIF SENGAJA
  // dilewati (tidak diresize) - ImageManipulator akan meratakan/merusak
  // animasinya jadi 1 frame JPEG.
  async function resizeForUpload(uri: string, mime: string): Promise<{ uri: string; mime: string }> {
    if (mime === "image/gif") return { uri, mime };
    try {
      const result = await ImageManipulator.manipulateAsync(
        uri,
        [{ resize: { width: 1600 } }],
        { compress: 0.85, format: ImageManipulator.SaveFormat.JPEG }
      );
      return { uri: result.uri, mime: "image/jpeg" };
    } catch {
      return { uri, mime }; // gagal resize (mis. gambar sudah kecil) - upload apa adanya, bukan blokir user.
    }
  }

  async function pickAndUpload(type: "thumbnail" | "activity") {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { setFormMessage("Izin galeri ditolak."); return; }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: type === "activity",
      quality: 0.8,
    });
    if (result.canceled || result.assets.length === 0) return;

    // BUG NYATA ditemukan user (2026-09-05, susulan W4A): flag
    // uploadingThumb/uploadingActivity SEBELUMNYA baru di-set TRUE
    // SETELAH `saveOrCreate()` (network round-trip bikin/update artikel
    // dulu) selesai - ada celah waktu SEBELUM flag itu true dimana tombol
    // Terbitkan/Simpan Draft SEMPAT enabled lagi (formSaving milik
    // saveOrCreate sendiri sudah balik false, uploadingThumb belum
    // sempat true). Diperbaiki: flag di-set TRUE PALING AWAL (sebelum
    // saveOrCreate dipanggil sama sekali) - tidak ada celah tersisa.
    if (type === "thumbnail") setUploadingThumb(true); else setUploadingActivity(true);
    const id = editingId ?? (await saveOrCreate());
    if (!id) {
      // saveOrCreate gagal (mis. judul masih kosong) - upload dibatalkan,
      // flag WAJIB dilepas lagi di sini juga (bukan cuma di akhir fungsi)
      // supaya tombol tidak nyangkut disabled selamanya kalau gagal di titik ini.
      if (type === "thumbnail") setUploadingThumb(false); else setUploadingActivity(false);
      setFormMessage((prev) => prev || "Isi judul dulu sebelum upload gambar.");
      return;
    }
    for (const asset of result.assets) {
      const { uri, mime } = await resizeForUpload(asset.uri, asset.mimeType ?? "image/jpeg");
      const res = await api.beritaAcaraUploadMedia(id, uri, mime, type);
      if (res.success) {
        setEditingMedia((prev) => type === "thumbnail" ? [...prev.filter((m) => m.media_type !== "thumbnail"), res.data] : [...prev, res.data]);
      } else {
        setFormMessage(res.message ?? "Upload gagal.");
        break;
      }
    }
    if (type === "thumbnail") setUploadingThumb(false); else setUploadingActivity(false);
  }

  // Simpan titik fokus thumbnail: tampilan langsung berubah (optimis), dikembalikan bila server menolak.
  async function ubahFokusThumbnail(f: Fokus) {
    const t = editingMedia.find((m) => m.media_type === "thumbnail");
    if (!editingId || !t) return;
    const lama = { fokus_x: t.fokus_x, fokus_y: t.fokus_y };
    const pasang = (v: { fokus_x?: number | null; fokus_y?: number | null }) => setEditingMedia((prev) => prev.map((m) => (m.id === t.id ? { ...m, ...v } : m)));
    pasang({ fokus_x: f.x, fokus_y: f.y });
    const res = await api.beritaAcaraUbahFokus(editingId, t.id, f);
    if (!res.success) {
      pasang(lama);
      setFormMessage(res.message ?? "Gagal menyimpan bagian gambar yang tampil. Coba lagi.");
    }
  }

  async function handleRemoveMedia(mediaId: number) {
    if (!editingId) return;
    const res = await api.beritaAcaraDeleteMedia(editingId, mediaId);
    if (res.success) setEditingMedia((prev) => prev.filter((m) => m.id !== mediaId));
  }
  async function handleAddLink() {
    const url = newLinkUrl.trim();
    if (!url) return;
    const id = editingId ?? (await saveOrCreate());
    if (!id) return;
    setLinkSaving(true);
    const res = await api.beritaAcaraAddLink(id, url);
    setLinkSaving(false);
    if (res.success) { setEditingLinks((prev) => [...prev, res.data]); setNewLinkUrl(""); }
    else setFormMessage(res.message ?? "Link tidak valid.");
  }
  async function handleRemoveLink(linkId: number) {
    if (!editingId) return;
    const res = await api.beritaAcaraDeleteLink(editingId, linkId);
    if (res.success) setEditingLinks((prev) => prev.filter((l) => l.id !== linkId));
  }

  const thumbnail = editingMedia.find((m) => m.media_type === "thumbnail");
  const activityImages = editingMedia.filter((m) => m.media_type === "activity");
  const daftarUntuk = (k: Kategori) => items.filter((p) => (p.kategori ?? "acara") === k && (statusFilter === "all" || p.status === statusFilter));
  const bisaTulis = akses ? akses[kategori] : true;

  if (view === "form") {
    return (
      <KeyboardAwareScrollView className="flex-1 bg-background px-4 pt-4" contentContainerStyle={{ paddingBottom: 32 + insets.bottom, gap: 16 }} bottomOffset={20}>
        <Pressable onPress={() => setView("list")} className="flex-row items-center gap-1.5 -ml-1"><ArrowLeft size={16} color={colors.mutedForeground} /><Text className="text-sm text-muted-foreground">Kembali ke Daftar</Text></Pressable>
        <Text className="text-lg font-bold text-foreground">{editingId ? "Edit" : "Buat"} {NAMA_KATEGORI[kategori]}{editingId ? "" : " Baru"}</Text>

        {formMessage ? (
          <View className="bg-emerald-50 dark:bg-emerald-900/10 border border-emerald-200 dark:border-emerald-800 rounded-md px-4 py-3 flex-row items-center gap-2">
            <CheckCircle size={16} color="#059669" /><Text className="text-sm text-emerald-800 flex-1">{formMessage}</Text>
          </View>
        ) : null}

        <View className="gap-1.5">
          <Text className="text-sm font-medium text-foreground">Judul Berita *</Text>
          <TextInput value={formTitle} onChangeText={setFormTitle} placeholder="Masukkan judul berita" className="bg-input-background border border-border rounded-md px-4 py-3 text-foreground" />
        </View>
        <View className="gap-1.5">
          <Text className="text-sm font-medium text-foreground">Isi / Narasi</Text>
          <TextInput value={formDescription} onChangeText={setFormDescription} placeholder="Tulis isi berita secara lengkap..." multiline numberOfLines={6} textAlignVertical="top" className="bg-input-background border border-border rounded-md px-4 py-3 text-foreground" style={{ minHeight: 120 }} />
        </View>
        <View className="gap-1.5">
          <Text className="text-sm font-medium text-foreground">Link (opsional, boleh lebih dari 1)</Text>
          {editingLinks.map((l) => (
            <View key={l.id} className="flex-row items-center gap-2 bg-muted rounded-md px-3 py-2">
              <Link2 size={13} color={colors.mutedForeground} /><Text numberOfLines={1} className="text-xs text-foreground flex-1">{l.url}</Text>
              <Pressable onPress={() => handleRemoveLink(l.id)}><X size={13} color={colors.mutedForeground} /></Pressable>
            </View>
          ))}
          <View className="flex-row gap-2">
            <TextInput value={newLinkUrl} onChangeText={setNewLinkUrl} placeholder="https://..." autoCapitalize="none" className="flex-1 bg-input-background border border-border rounded-md px-4 py-3 text-foreground" />
            <Pressable onPress={handleAddLink} disabled={linkSaving || !newLinkUrl.trim()} className="px-4 justify-center rounded-md border border-border"><Text className="text-sm font-medium text-foreground">Tambah</Text></Pressable>
          </View>
        </View>
        <View className="gap-1.5">
          <Text className="text-sm font-medium text-foreground">Nama Penulis (opsional)</Text>
          <TextInput value={formAuthorName} onChangeText={setFormAuthorName} placeholder="Kosongkan utk pakai nama akun ini" className="bg-input-background border border-border rounded-md px-4 py-3 text-foreground" />
        </View>
        {kategori === "keuangan" ? (
          <View className="gap-2 border border-border rounded-md p-4">
            <Text className="text-sm font-medium text-foreground">Tujuan katalog</Text>
            <Pressable onPress={() => setFormSemuaKatalog((v) => !v)} accessibilityRole="checkbox" accessibilityState={{ checked: formSemuaKatalog }} className="flex-row items-center gap-2">
              <CheckCircle size={20} color={formSemuaKatalog ? "#16a34a" : "#9ca3af"} />
              <Text className="text-sm text-foreground">Semua katalog yang saya kelola ({catalogs.length})</Text>
            </Pressable>
            {!formSemuaKatalog ? catalogs.map((c) => (
              <Pressable key={c.id} onPress={() => setFormKatalogIds((ids) => (ids.includes(c.id) ? ids.filter((x) => x !== c.id) : [...ids, c.id]))} accessibilityRole="checkbox" accessibilityState={{ checked: formKatalogIds.includes(c.id) }} className="flex-row items-center gap-2">
                <CheckCircle size={20} color={formKatalogIds.includes(c.id) ? "#16a34a" : "#9ca3af"} />
                <Text className="text-sm text-foreground">{c.nama}</Text>
              </Pressable>
            )) : null}
            {catalogs.length === 0 ? <Text className="text-xs text-muted-foreground">Anda belum ditautkan ke katalog untuk berita keuangan. Hubungi Admin IT.</Text> : null}
            <Text className="text-xs text-muted-foreground">Berita keuangan hanya dibaca orang di katalog tujuan dan tidak tampil di website yayasan.</Text>
          </View>
        ) : (
        <View className="flex-row gap-3">
          <View className="flex-1 gap-1.5"><Text className="text-sm font-medium text-foreground">Kategori</Text><SimplePicker value={formCategory} options={CATEGORY_OPTIONS} onChange={setFormCategory} /></View>
          <View className="flex-1 gap-1.5">
            <Text className="text-sm font-medium text-foreground">Katalog</Text>
            <SimplePicker
              value={formCatalogId == null ? "ALL" : String(formCatalogId)}
              options={
                isGlobalBeritaAdmin()
                  ? [{ value: "ALL", label: "Semua Katalog (seluruh yayasan)" }, ...catalogs.map((c) => ({ value: String(c.id), label: c.nama }))]
                  // admin_media - HANYA katalog yang dipegang sendiri, TIDAK
                  // ADA "Semua Katalog" (server menolak 403 kalau dicoba).
                  : catalogs.filter((c) => myAdminMediaCatalogIds().includes(c.id)).map((c) => ({ value: String(c.id), label: c.nama }))
              }
              onChange={(v) => setFormCatalogId(v === "ALL" ? null : Number(v))}
            />
          </View>
        </View>
        )}
        <View className="gap-1.5">
          <Text className="text-sm font-medium text-foreground">Tanggal Kegiatan (YYYY-MM-DD)</Text>
          <TextInput value={formActivityDate} onChangeText={setFormActivityDate} placeholder="2026-08-21" className="bg-input-background border border-border rounded-md px-4 py-3 text-foreground" />
        </View>
        {kategori === "acara" ? (
        <Pressable onPress={() => setFormTampilWebsite((v) => !v)} accessibilityRole="checkbox" accessibilityState={{ checked: formTampilWebsite }} className="flex-row items-start gap-3 border border-border rounded-md p-4">
          <CheckCircle size={22} color={formTampilWebsite ? "#16a34a" : "#9ca3af"} />
          <View className="flex-1 gap-0.5">
            <Text className="text-sm font-medium text-foreground">Tampilkan di website yayasan</Text>
            <Text className="text-xs text-muted-foreground">Setelah diterbitkan, berita ini ikut tampil di bagian Info Terbaru website (yayasanalikhlas86.sch.id) dan dapat dilihat siapa saja tanpa login. Matikan untuk berita internal, atau yang memuat foto/data siswa.</Text>
          </View>
        </Pressable>
        ) : null}

        <View className="border border-border rounded-md p-4 gap-3">
          <View className="flex-row items-center gap-1.5"><ImageIcon size={14} color={colors.foreground} /><Text className="text-sm font-semibold text-foreground">Media</Text></View>
          <View>
            <Text className="text-xs text-muted-foreground mb-2">Thumbnail (1 gambar sampul)</Text>
            {thumbnail ? (
              <View className="mb-2">
                <PemilihFokus uri={mediaUrl(thumbnail) ?? ""} fokus={bacaFokus(thumbnail)} onSelesai={ubahFokusThumbnail} disabled={uploadingThumb || formSaving}>
                  <Pressable onPress={() => handleRemoveMedia(thumbnail.id)} className="absolute top-1.5 right-1.5 bg-black/60 rounded-full p-1"><X size={12} color="#fff" /></Pressable>
                </PemilihFokus>
                <Text className="text-xs text-muted-foreground mt-1.5">Foto lanskap (16:9) paling pas. Geser gambar untuk memilih bagian yang tampil di daftar berita; saat dibuka, gambar tampil utuh.</Text>
              </View>
            ) : null}
            <Pressable onPress={() => pickAndUpload("thumbnail")} disabled={uploadingThumb || formSaving} className="flex-row items-center gap-2">
              {uploadingThumb ? <ActivityIndicator size="small" color={colors.primary} /> : <Upload size={14} color={colors.primary} />}
              <Text className="text-sm text-primary">{uploadingThumb ? "Mengunggah..." : thumbnail ? "Ganti Thumbnail" : "Upload Thumbnail"}</Text>
            </Pressable>
          </View>
          <View>
            <Text className="text-xs text-muted-foreground mb-2">Gambar Kegiatan ({activityImages.length})</Text>
            <View className="flex-row flex-wrap gap-2 mb-2">
              {activityImages.map((img) => (
                <View key={img.id}>
                  <Image source={{ uri: mediaUrl(img) }} className="w-20 h-20 rounded-md" resizeMode="cover" />
                  <Pressable onPress={() => handleRemoveMedia(img.id)} className="absolute -top-1.5 -right-1.5 bg-black/60 rounded-full p-1"><X size={10} color="#fff" /></Pressable>
                </View>
              ))}
            </View>
            <Pressable onPress={() => pickAndUpload("activity")} disabled={uploadingActivity || formSaving} className="flex-row items-center gap-2">
              {uploadingActivity ? <ActivityIndicator size="small" color={colors.primary} /> : <Upload size={14} color={colors.primary} />}
              <Text className="text-sm text-primary">{uploadingActivity ? "Mengunggah..." : "Tambah Gambar Kegiatan"}</Text>
            </Pressable>
          </View>
        </View>

        {/* uploadingThumb/uploadingActivity ikut masuk disabled (2026-09-05,
            W4A) - SEBELUMNYA cuma formSaving/judul kosong yg dicek, jadi bisa
            tap Terbitkan SAAT upload gambar masih berjalan: publish langsung
            jalan (status berubah) padahal baris media belum sempat ke-INSERT
            - hasilnya berita terbit dgn gambar blank/hilang total (laporan
            user, terbukti pas upload >1MB yg makan waktu lumayan). */}
        <View className="flex-row gap-3">
          <Pressable onPress={handleSaveDraft} disabled={formSaving || uploadingThumb || uploadingActivity || !formTitle.trim()} className="flex-1 flex-row items-center justify-center gap-2 py-3 border border-border rounded-md">
            <Save size={15} color={colors.foreground} /><Text className="text-sm font-medium text-foreground">{formSaving ? "Menyimpan..." : "Simpan Draft"}</Text>
          </Pressable>
          <Pressable onPress={handlePublish} disabled={formSaving || uploadingThumb || uploadingActivity || !formTitle.trim()} className="flex-1 flex-row items-center justify-center gap-2 py-3 bg-primary rounded-md">
            <Send size={15} color={colors.primaryForeground} /><Text className="text-sm font-semibold text-primary-foreground">{(uploadingThumb || uploadingActivity) ? "Menunggu upload..." : formSaving ? "Memproses..." : "Terbitkan"}</Text>
          </Pressable>
        </View>
      </KeyboardAwareScrollView>
    );
  }

  const bagian: Kategori[] = akses?.acara && akses?.keuangan ? ["acara", "keuangan"] : [kategori];
  const aktifBagian = Math.max(0, bagian.indexOf(kategori));
  const pilihBagian = (i: number) => { setKategori(bagian[i]); setStatusFilter("all"); };
  return (
    <GayaRata.Provider value>
    <View className="flex-1 bg-background">
      <TabRata tab={bagian.map((k) => ({ label: NAMA_KATEGORI[k] }))} aktif={aktifBagian} onPilih={pilihBagian} />
      <View className="px-4 py-2 gap-2">
      <View className="flex-row items-center justify-between">
        <Text className="text-base font-bold text-foreground">Kelola Berita</Text>
        {bisaTulis ? <Pressable onPress={openCreate} className="flex-row items-center gap-1.5 bg-primary px-3 py-2 rounded-md"><Plus size={15} color={colors.primaryForeground} /><Text className="text-sm font-semibold text-primary-foreground">Tambah</Text></Pressable> : null}
      </View>
      <View className="flex-row gap-2">
        {(["all", "disetujui", "draft"] as const).map((f) => (
          <Pressable key={f} onPress={() => setStatusFilter(f)} className={`px-3 py-1.5 rounded-md ${statusFilter === f ? "bg-primary" : "bg-secondary"}`}>
            <Text className={`text-xs font-medium ${statusFilter === f ? "text-primary-foreground" : "text-foreground"}`}>{f === "all" ? "Semua" : f === "disetujui" ? "Terbit" : "Draft"}</Text>
          </Pressable>
        ))}
      </View>
      </View>
      <PanelGeser aktif={aktifBagian} onPilih={pilihBagian} panel={bagian.map((k) => (
        <Halaman>
          {loading ? (
        <ActivityIndicator color={colors.primary} />
      ) : daftarUntuk(k).length === 0 ? (
        <View className="py-12 items-center">
          <Text className="text-muted-foreground text-sm">Belum ada berita untuk filter ini.</Text>
          <Pressable onPress={openCreate}><Text className="mt-3 text-primary text-sm font-medium">+ Buat berita pertama</Text></Pressable>
        </View>
      ) : (
        daftarUntuk(k).map((item) => {
          const thumb = item.media.find((m) => m.media_type === "thumbnail");
          return (
            <View key={item.id} className="-mx-4 bg-card border-y border-border p-4 gap-2">
              <View className="flex-row items-start justify-between gap-2">
                <View className="flex-1">
                  <View className="flex-row items-center gap-2 mb-1">
                    <StatusBadge status={item.status} />
                    {item.category ? <Text className="text-xs text-muted-foreground">{item.category}</Text> : null}
                    {item.kategori === "keuangan" && item.katalog ? <Text className="text-xs text-muted-foreground">Untuk: {item.katalog.map((k) => k.kode).join(", ")}</Text> : null}
                  </View>
                  <Text numberOfLines={2} className="font-semibold text-foreground text-sm">{item.title}</Text>
                  <Text className="text-xs text-muted-foreground mt-1">{item.approved_at ? `Terbit: ${formatDate(item.approved_at)}` : `Dibuat: ${formatDate(item.created_at)}`}</Text>
                </View>
                {thumb ? <GambarFokus uri={mediaUrl(thumb) ?? ""} fokus={bacaFokus(thumb)} className="w-16 h-16 rounded-md" /> : null}
              </View>
              <View className="flex-row gap-3 flex-wrap items-center">
                <Pressable onPress={() => openEdit(item)} className="flex-row items-center gap-1"><Edit2 size={12} color={colors.primary} /><Text className="text-xs text-primary font-medium">Edit</Text></Pressable>
                {item.status !== "disetujui" ? (
                  <Pressable onPress={() => handlePublishFromList(item.id)} className="flex-row items-center gap-1"><Send size={12} color="#16a34a" /><Text className="text-xs text-green-600 dark:text-green-400 font-medium">Terbitkan</Text></Pressable>
                ) : null}
                <Pressable onPress={() => onNavigate("berita-acara-viewer", { newsId: item.id })} className="flex-row items-center gap-1"><Eye size={12} color={colors.mutedForeground} /><Text className="text-xs text-muted-foreground">Preview</Text></Pressable>
                <Pressable onPress={() => handleDelete(item.id)} className="flex-row items-center gap-1 ml-auto">
                  <Trash2 size={12} color={confirmDeleteId === item.id ? "#dc2626" : colors.mutedForeground} />
                  <Text className={`text-xs font-medium ${confirmDeleteId === item.id ? "text-red-600 dark:text-red-400" : "text-muted-foreground"}`}>{confirmDeleteId === item.id ? "Konfirmasi Hapus?" : "Hapus"}</Text>
                </Pressable>
              </View>
            </View>
          );
        })
      )}
        </Halaman>
      ))} />
    </View>
    </GayaRata.Provider>
  );
}
