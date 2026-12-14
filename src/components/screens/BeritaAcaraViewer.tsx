// ============================================================
// BERITA ACARA VIEWER — port native dari webview. Embed iframe YouTube/
// Instagram/Facebook (webview punya ini) DISEDERHANAKAN jadi buka link
// eksternal via Linking - RN tidak punya iframe, dan react-native-webview
// utk tiap link jadi berat/tidak konsisten dgn keamanan platform. Semua
// fungsi INTI (baca, galeri foto+lightbox, like, komentar+balas+hapus+
// blokir) tetap 100% ada.
// ============================================================
import { segar } from "../../services/simpananData";
import React, { useState, useEffect, useLayoutEffect } from "react";
import { View, Text, Image, Pressable, ScrollView, TextInput, ActivityIndicator, Linking, Alert } from "react-native";
import * as Clipboard from "expo-clipboard";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { Calendar, User, ImageIcon, Tag, Link2, X, Heart, MessageCircle, Send, Ban, Reply, Copy, Flag, EyeOff, Trash2, Pencil, ChevronDown, Check } from "lucide-react-native";
import { api, resolveAvatarUrl } from "../../services/api";
import { GambarFokus } from "../ui/GambarFokus";
import { bacaFokus } from "../../utils/fokusGambar";
import { getActiveSession, getLinkedParentAccount, getLinkedStaffAccount, getSavedAccounts, jenisAkun, type SavedAccount } from "../../services/authService";
import { useThemeColors } from "../../context/ThemeContext";
import { useImageReloadGeneration } from "../../services/networkService";

interface Media { id: number; media_type: "thumbnail" | "activity"; url: string; fokus_x?: number | null; fokus_y?: number | null; }
interface LinkItem { id: number; url: string; thumbnail_url: string | null; }
interface BeritaDetail {
  id: number; title: string; category: string | null; description: string | null; author_name: string | null;
  activity_date: string | null; approved_at: string | null; created_by_name: string; kategori?: "acara" | "keuangan"; katalog?: { id: number; kode: string; nama: string }[]; media: Media[]; links: LinkItem[];
  likes_count: number; liked_by_me: boolean; blocked_from_commenting: boolean;
}
interface CommentItem {
  id: number; comment: string; parent_comment_id: number | null; created_at: string; user_id: number; full_name: string; avatar_url: string | null;
  likes_count: number; liked_by_me: boolean; is_edited: boolean; report_count?: number;
}

// admin_media_sd/tk DIGABUNG jadi generik (2026-09-14, Sistem Katalog) -
// nama lama TETAP dicek (pola "legacy names") jaga2 sesi lama.
const CAN_MODERATE_ROLES = ["Admin IT", "Supervisor", "Admin Media", "Admin Media (SD)", "Admin Media (TK & Playground)"];
// Guru/Pegawai pemegang capability admin_media/supervisor juga lolos requireManage di backend
// (routes/beritaAcara.js) - role literal saja tidak cukup.
const CAN_MODERATE_CAPS = ["admin_media", "supervisor"];
function formatDate(iso: string) { return new Date(iso).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" }); }
function initials(name: string) { return name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join(""); }

// Tahan sebuah komentar membuka menu opsi (seperti Facebook). "Balas"/"Suka" tetap selalu tampil.
function CommentRow({ comment, canModerate, editing, onReply, onLike, onMenu, onEdit, onCancelEdit }: {
  comment: CommentItem; canModerate: boolean; editing: boolean;
  onReply: () => void; onLike: () => void; onMenu: () => void; onEdit: (newText: string) => void; onCancelEdit: () => void;
}) {
  const colors = useThemeColors();
  const avatar = resolveAvatarUrl(comment.avatar_url);
  // Reload gambar otomatis begitu online kembali (2026-09-05, W4E).
  const reloadGen = useImageReloadGeneration();
  const [draft, setDraft] = useState(comment.comment);
  useEffect(() => { if (editing) setDraft(comment.comment); }, [editing, comment.comment]);

  const avatarNode = (
    <View className="w-7 h-7 rounded-full bg-secondary items-center justify-center overflow-hidden">
      {avatar ? <Image key={reloadGen} source={{ uri: avatar }} className="w-full h-full" /> : <Text className="text-[10px] font-bold text-foreground">{initials(comment.full_name)}</Text>}
    </View>
  );

  if (editing) {
    return (
      <View className="flex-row items-start gap-2">
        {avatarNode}
        <View className="flex-1 gap-1.5">
          <TextInput value={draft} onChangeText={setDraft} multiline className="bg-input-background border border-border rounded-md px-3 py-2 text-sm text-foreground" />
          <View className="flex-row gap-3">
            <Pressable onPress={onCancelEdit}><Text className="text-xs text-muted-foreground">Batal</Text></Pressable>
            <Pressable onPress={() => { if (draft.trim()) onEdit(draft.trim()); }}><Text className="text-xs text-primary font-semibold">Simpan</Text></Pressable>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View className="flex-row items-start gap-2">
      {avatarNode}
      <Pressable onLongPress={onMenu} delayLongPress={350} className="flex-1 bg-muted rounded-md px-3 py-2">
        <Text className="text-xs font-semibold text-foreground">{comment.full_name}</Text>
        <Text className="text-sm text-foreground">{comment.comment}</Text>
        {comment.is_edited && <Text className="text-[10px] text-muted-foreground mt-0.5">(diubah)</Text>}
        {canModerate && (comment.report_count ?? 0) > 0 && <Text className="text-[11px] font-medium text-red-500 mt-0.5">Dilaporkan {comment.report_count}x</Text>}
        <View className="flex-row items-center gap-3 mt-1.5">
          <Pressable onPress={onReply}><Text className="text-xs text-primary font-medium">Balas</Text></Pressable>
          <Pressable onPress={onLike} className="flex-row items-center gap-1">
            <Heart size={12} color={comment.liked_by_me ? "#ef4444" : colors.mutedForeground} fill={comment.liked_by_me ? "#ef4444" : "none"} />
            {comment.likes_count > 0 && <Text className="text-xs text-muted-foreground">{comment.likes_count}</Text>}
          </Pressable>
        </View>
      </Pressable>
    </View>
  );
}

interface AksiKomentar { kunci: string; label: string; Ikon: React.ComponentType<{ size?: number; color?: string }>; bahaya?: boolean; jalankan: () => void }

// Lembar dari bawah layar. Overlay biasa (BUKAN <Modal>, lihat catatan di AccountSwitcher.tsx).
function LembarBawah({ judul, onTutup, children }: { judul: string; onTutup: () => void; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    // elevation HANYA di pembungkus transparan: Android menggambar bayangan elevation sebagai kotak yang tembus lewat latar tembus pandang.
    <View className="absolute inset-0" style={{ zIndex: 60, elevation: 60 }}>
      <Pressable className="flex-1 bg-black/50 justify-end" onPress={onTutup}>
        <Pressable onPress={() => {}} className="bg-card rounded-t-2xl" style={{ paddingBottom: 8 + insets.bottom }}>
          <View className="self-center mt-2 h-1 w-10 rounded-full bg-border" />
          <Text className="px-5 pt-3 pb-1 text-center text-xs text-muted-foreground">{judul}</Text>
          {children}
        </Pressable>
      </Pressable>
    </View>
  );
}

function AvatarKecil({ akun, ukuran = 36 }: { akun: SavedAccount; ukuran?: number }) {
  const url = resolveAvatarUrl(akun.avatarUrl);
  return (
    <View className="rounded-full bg-secondary items-center justify-center overflow-hidden" style={{ width: ukuran, height: ukuran }}>
      {url ? <Image source={{ uri: url }} style={{ width: ukuran, height: ukuran }} /> : <Text className="text-[11px] font-bold text-foreground">{akun.avatarInitials}</Text>}
    </View>
  );
}

// The whole page (article and comments) sits on the card colour, easier to read than the page colour.
// sebagaiOrtu: dibuka dari notifikasi sisi anak (akun Orang Tua tertaut) - seluruh permintaan & identitas komentar memakai akun itu.
export function BeritaAcaraViewer({ newsId, onNavigate, sebagaiOrtu = false }: { newsId?: string; onNavigate: (screen: string, params?: Record<string, unknown>) => void; sebagaiOrtu?: boolean }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [post, setPost] = useState<BeritaDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [newComment, setNewComment] = useState("");
  const [commentSaving, setCommentSaving] = useState(false);
  const [likeBusy, setLikeBusy] = useState(false);
  const [replyingTo, setReplyingTo] = useState<{ id: number; full_name: string } | null>(null);
  const [moderationMessage, setModerationMessage] = useState("");
  const session = getActiveSession();
  const akunOrtu = sebagaiOrtu ? getLinkedParentAccount() : null; // null = tak ada akun Orang Tua tertaut -> pakai akun aktif
  const ortu = akunOrtu !== null;
  const myUserId = Number((akunOrtu?.id ?? session?.accountId ?? "").replace("USR", ""));
  const canModerate = ortu ? false : session
    ? CAN_MODERATE_ROLES.includes(session.role) || (session.capabilities ?? []).some((c) => CAN_MODERATE_CAPS.includes(c))
    : false;
  // Akun yang bisa dipakai berkomentar di berita ini: akun dasar layar ini + akun pasangannya (Office <-> Orang Tua, nomor HP sama).
  // Pilihan hanya berlaku untuk komentar baru; suka dan lain-lain tetap atas nama akun dasar.
  const sesiAkun: SavedAccount | null = session ? getSavedAccounts().find((a) => a.id === session.accountId) ?? null : null;
  const akunDasar: SavedAccount | null = akunOrtu ?? sesiAkun;
  const akunLain: SavedAccount | null = !akunDasar ? null
    : ortu ? sesiAkun
    : session?.role === "Orang Tua" ? getLinkedStaffAccount() : getLinkedParentAccount();
  const [komentarSebagai, setKomentarSebagai] = useState<string | null>(null);
  const akunKomentar = akunLain && komentarSebagai === akunLain.id ? akunLain : akunDasar;
  const idAkun = (a: SavedAccount | null) => Number((a?.id ?? "").replace("USR", ""));
  // Jalur (token) untuk bertindak atas komentar milik akun tertentu.
  const jalurAkun = (a: SavedAccount | null): boolean | string => (!a || a.id === akunDasar?.id ? ortu : a.token);
  const milikSaya = (c: CommentItem) => c.user_id === myUserId || (akunLain !== null && c.user_id === idAkun(akunLain));
  const jalurKomentar = (c: CommentItem) => (akunLain && c.user_id === idAkun(akunLain) ? akunLain.token : ortu);
  const [menuKomentar, setMenuKomentar] = useState<CommentItem | null>(null);
  const [pilihAkunTerbuka, setPilihAkunTerbuka] = useState(false);
  const [sedangUbah, setSedangUbah] = useState<number | null>(null);
  const [toast, setToast] = useState<{ teks: string; urungkan?: () => void } | null>(null);
  // Reload gambar otomatis begitu online kembali (2026-09-05, W4E) - lihat
  // catatan lengkap di services/networkService.ts.
  const reloadGen = useImageReloadGeneration();

  // reloadGen ikut dependency (2026-09-05, susulan W4E) - auto-retry
  // begitu TERDETEKSI online kembali, sama alasan dgn BeritaAcaraScreen.tsx
  // (koneksi terputus PAS layar ini fetch, jangan nyangkut di pesan error).
  useLayoutEffect(() => {
    if (!newsId) { setError("Berita tidak ditemukan."); setLoading(false); return; }
    (async () => {
      setLoading(true);
      setError("");
      await segar(`berita-detail:${newsId}:${ortu}`, () => api.beritaAcaraDetail(Number(newsId), ortu), (res: any) => {
      if (res.success) {
        setPost(res.data);
        void segar(`berita-komentar:${newsId}:${ortu}`, () => api.beritaAcaraComments(Number(newsId), ortu), (commentsRes: any) => {
        if (commentsRes.success) setComments(commentsRes.data);
        });
      } else setError(res.message ?? "Berita tidak ditemukan.");
      setLoading(false);
      });
    })();
  }, [newsId, reloadGen, ortu]);

  async function handleToggleLike() {
    if (!post || likeBusy) return;
    setLikeBusy(true);
    const res = await api.beritaAcaraToggleLike(post.id, ortu);
    setLikeBusy(false);
    if (res.success) setPost({ ...post, liked_by_me: res.data.liked, likes_count: res.data.likes_count });
  }
  async function handleAddComment() {
    if (!post || !newComment.trim()) return;
    setCommentSaving(true);
    const res = await api.beritaAcaraAddComment(post.id, newComment.trim(), replyingTo?.id, jalurAkun(akunKomentar));
    setCommentSaving(false);
    if (res.success) { setComments((prev) => [...prev, res.data]); setNewComment(""); setReplyingTo(null); }
  }
  async function handleDeleteComment(c: CommentItem) {
    if (!post) return;
    const commentId = c.id;
    const res = await api.beritaAcaraDeleteComment(post.id, commentId, jalurKomentar(c));
    if (res.success) setComments((prev) => prev.filter((c) => c.id !== commentId && c.parent_comment_id !== commentId));
  }
  async function handleEditComment(c: CommentItem, newText: string) {
    if (!post) return;
    const res = await api.beritaAcaraEditComment(post.id, c.id, newText, jalurKomentar(c));
    if (res.success) {
      setComments((prev) => prev.map((x) => (x.id === c.id ? { ...x, comment: newText, is_edited: true } : x)));
      setSedangUbah(null);
    }
  }

  function tampilToast(teks: string, urungkan?: () => void) {
    setToast({ teks, urungkan });
    setTimeout(() => setToast((t) => (t?.teks === teks ? null : t)), urungkan ? 7000 : 4000);
  }

  async function muatUlangKomentar() {
    if (!post) return;
    const r = await api.beritaAcaraComments(post.id, ortu);
    if (r.success) setComments(r.data);
  }

  async function handleReport(c: CommentItem) {
    if (!post) return;
    const res = await api.beritaAcaraReportComment(post.id, c.id, ortu);
    tampilToast(res.message ?? (res.success ? "Laporan terkirim." : "Gagal melaporkan."));
  }

  async function handleHide(c: CommentItem) {
    if (!post) return;
    const res = await api.beritaAcaraHideComment(post.id, c.id, ortu);
    if (!res.success) { tampilToast(res.message ?? "Gagal menyembunyikan."); return; }
    setComments((prev) => prev.filter((x) => x.id !== c.id && x.parent_comment_id !== c.id));
    tampilToast("Komentar disembunyikan.", async () => {
      await api.beritaAcaraUnhideComment(post.id, c.id, ortu);
      setToast(null);
      await muatUlangKomentar();
    });
  }

  async function handleSalin(c: CommentItem) {
    try { await Clipboard.setStringAsync(c.comment); tampilToast("Komentar disalin."); }
    catch { tampilToast("Tidak bisa menyalin di perangkat ini."); }
  }

  function konfirmasi(judul: string, pesan: string, labelYa: string, jalan: () => void) {
    Alert.alert(judul, pesan, [{ text: "Batal", style: "cancel" }, { text: labelYa, style: "destructive", onPress: jalan }]);
  }

  function aksiUntuk(c: CommentItem, balasKe: { id: number; full_name: string }): AksiKomentar[] {
    const saya = milikSaya(c);
    const daftar: AksiKomentar[] = [
      { kunci: "balas", label: "Balas", Ikon: Reply, jalankan: () => setReplyingTo(balasKe) },
      { kunci: "salin", label: "Salin", Ikon: Copy, jalankan: () => { void handleSalin(c); } },
    ];
    if (saya) daftar.push({ kunci: "ubah", label: "Ubah", Ikon: Pencil, jalankan: () => setSedangUbah(c.id) });
    else {
      daftar.push({ kunci: "laporkan", label: "Laporkan", Ikon: Flag, jalankan: () => konfirmasi("Laporkan komentar", "Laporkan komentar ini ke pengelola?", "Laporkan", () => { void handleReport(c); }) });
      daftar.push({ kunci: "sembunyikan", label: "Sembunyikan", Ikon: EyeOff, jalankan: () => { void handleHide(c); } });
    }
    if (saya || canModerate) daftar.push({ kunci: "hapus", label: "Hapus", Ikon: Trash2, bahaya: true, jalankan: () => konfirmasi("Hapus komentar", "Hapus komentar ini?", "Hapus", () => { void handleDeleteComment(c); }) });
    if (canModerate && !saya) daftar.push({ kunci: "blokir", label: "Blokir pengomentar", Ikon: Ban, bahaya: true, jalankan: () => { void handleBlockCommenter(c.id); } });
    return daftar;
  }
  async function handleLikeComment(commentId: number) {
    if (!post) return;
    const res = await api.beritaAcaraToggleCommentLike(post.id, commentId, ortu);
    if (res.success) {
      setComments((prev) => prev.map((c) => (c.id === commentId ? { ...c, liked_by_me: res.data.liked, likes_count: res.data.likes_count } : c)));
    }
  }
  async function handleBlockCommenter(commentId: number) {
    if (!post) return;
    const res = await api.beritaAcaraBlockCommenter(post.id, commentId);
    setModerationMessage(res.message ?? (res.success ? "Berhasil." : "Gagal memblokir."));
    setTimeout(() => setModerationMessage(""), 4000);
  }

  if (loading) return <View className="flex-1 items-center justify-center bg-card"><ActivityIndicator color={colors.primary} /></View>;
  if (!post) {
    return (
      <View className="flex-1 items-center justify-center bg-card gap-3 px-8">
        <Text className="text-muted-foreground text-center">{error || "Berita tidak ditemukan."}</Text>
        <Pressable onPress={() => onNavigate("berita-acara")}><Text className="text-primary text-sm font-medium">← Kembali</Text></Pressable>
      </View>
    );
  }

  const thumbnail = post.media.find((m) => m.media_type === "thumbnail");
  const activityImages = post.media.filter((m) => m.media_type === "activity");

  return (
    <>
    <KeyboardAwareScrollView className="flex-1 bg-card" contentContainerStyle={{ paddingBottom: 32 + insets.bottom }} bottomOffset={20}>
      {thumbnail ? (
        <Pressable onPress={() => setLightbox(resolveAvatarUrl(thumbnail.url))}>
          <GambarFokus key={reloadGen} uri={resolveAvatarUrl(thumbnail.url) ?? ""} fokus={bacaFokus(thumbnail)} className="w-full h-52" />
        </Pressable>
      ) : (
        <View className="w-full h-40 bg-primary/10 items-center justify-center"><ImageIcon size={40} color={colors.primary} /></View>
      )}

      <View className="px-4 py-5 gap-4">
        {post.category ? (
          <View className="self-start flex-row items-center gap-1 bg-primary/10 px-2.5 py-1 rounded-md">
            <Tag size={10} color={colors.primary} /><Text className="text-xs text-primary font-medium">{post.category}</Text>
          </View>
        ) : null}

        {post.kategori === "keuangan" ? (
          <View className="self-start px-2.5 py-1 rounded-md bg-primary/10"><Text className="text-xs font-semibold text-primary">Berita Keuangan{post.katalog && post.katalog.length > 0 ? ` · ${post.katalog.map((k) => k.nama).join(", ")}` : ""}</Text></View>
        ) : null}
        <Text className="text-xl font-bold text-foreground">{post.title}</Text>

        <View className="gap-1.5">
          {(post.approved_at || post.activity_date) && (
            <View className="flex-row items-center gap-1.5"><Calendar size={13} color={colors.mutedForeground} /><Text className="text-xs text-muted-foreground">{formatDate(post.approved_at ?? post.activity_date!)}</Text></View>
          )}
          <View className="flex-row items-center gap-1.5"><User size={13} color={colors.mutedForeground} /><Text className="text-xs text-muted-foreground">{post.author_name || post.created_by_name}</Text></View>
        </View>

        {post.description ? <Text className="text-sm text-foreground leading-relaxed">{post.description}</Text> : null}

        {post.links.length > 0 && (
          <View className="gap-2">
            {post.links.map((link) => (
              <Pressable key={link.id} onPress={() => Linking.openURL(link.url)} className="flex-row items-center gap-1.5">
                <Link2 size={15} color={colors.primary} />
                <Text numberOfLines={1} className="text-sm text-primary flex-1">{link.url}</Text>
              </Pressable>
            ))}
          </View>
        )}

        {activityImages.length > 0 && (
          <View className="gap-3 mt-2">
            <View className="flex-row items-center gap-1.5"><ImageIcon size={14} color={colors.foreground} /><Text className="text-sm font-semibold text-foreground">Foto Kegiatan</Text></View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {activityImages.map((img) => (
                <Pressable key={img.id} onPress={() => setLightbox(resolveAvatarUrl(img.url))} className="mr-2">
                  <Image key={reloadGen} source={{ uri: resolveAvatarUrl(img.url) ?? undefined }} className="w-40 h-40 rounded-md" resizeMode="cover" />
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        <View className="flex-row items-center gap-4 pt-3 border-t border-border">
          <Pressable onPress={handleToggleLike} disabled={likeBusy} className="flex-row items-center gap-1.5">
            <Heart size={18} color={post.liked_by_me ? "#ef4444" : colors.mutedForeground} fill={post.liked_by_me ? "#ef4444" : "none"} />
            <Text className={`text-sm font-medium ${post.liked_by_me ? "text-red-500" : "text-muted-foreground"}`}>{post.likes_count}</Text>
          </Pressable>
          <View className="flex-row items-center gap-1.5"><MessageCircle size={18} color={colors.mutedForeground} /><Text className="text-sm text-muted-foreground">{comments.length}</Text></View>
        </View>

        <View className="gap-3">
          <Text className="text-sm font-semibold text-foreground">Komentar</Text>
          {moderationMessage ? <Text className="text-xs text-center text-primary bg-primary/10 rounded-md py-2">{moderationMessage}</Text> : null}
          {replyingTo && (
            <View className="flex-row items-center justify-between bg-muted rounded-md px-3 py-1.5">
              <Text className="text-xs text-muted-foreground">Membalas <Text className="font-semibold text-foreground">{replyingTo.full_name}</Text></Text>
              <Pressable onPress={() => setReplyingTo(null)}><X size={13} color={colors.mutedForeground} /></Pressable>
            </View>
          )}
          {post.blocked_from_commenting ? (
            <View className="flex-row items-center gap-2 bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800 rounded-md px-4 py-3">
              <Ban size={16} color="#ef4444" />
              <Text className="text-xs text-red-600 dark:text-red-400 flex-1">Admin memblokir Anda untuk berkomentar.</Text>
            </View>
          ) : (
            <View className="flex-row items-center gap-2">
              {akunLain && akunKomentar && (
                <Pressable onPress={() => setPilihAkunTerbuka(true)} accessibilityLabel={`Berkomentar sebagai ${akunKomentar.fullName}. Ganti akun`} className="h-10 pl-1 pr-1.5 rounded-full bg-muted flex-row items-center">
                  <AvatarKecil akun={akunKomentar} ukuran={32} />
                  <ChevronDown size={14} color={colors.mutedForeground} />
                </Pressable>
              )}
              <TextInput
                value={newComment}
                onChangeText={setNewComment}
                placeholder={replyingTo ? `Balas ${replyingTo.full_name}...` : akunLain && akunKomentar ? `Komentar sebagai ${akunKomentar.fullName}...` : "Tulis komentar..."}
                className="flex-1 bg-muted border border-border rounded-md px-4 py-2.5 text-sm text-foreground"
              />
              <Pressable onPress={handleAddComment} disabled={commentSaving || !newComment.trim()} className="w-10 h-10 rounded-md bg-primary items-center justify-center">
                <Send size={16} color={colors.primaryForeground} />
              </Pressable>
            </View>
          )}
          {comments.length === 0 ? (
            <Text className="text-xs text-muted-foreground text-center py-3">Belum ada komentar.</Text>
          ) : (
            <View className="gap-3">
              {comments.filter((c) => !c.parent_comment_id).map((c) => (
                <View key={c.id} className="gap-2">
                  <CommentRow
                    comment={c} canModerate={canModerate} editing={sedangUbah === c.id}
                    onReply={() => setReplyingTo({ id: c.id, full_name: c.full_name })}
                    onLike={() => handleLikeComment(c.id)}
                    onMenu={() => setMenuKomentar(c)}
                    onEdit={(text) => handleEditComment(c, text)}
                    onCancelEdit={() => setSedangUbah(null)}
                  />
                  {comments.filter((r) => r.parent_comment_id === c.id).map((r) => (
                    <View key={r.id} className="ml-6">
                      <CommentRow
                        comment={r} canModerate={canModerate} editing={sedangUbah === r.id}
                        onReply={() => setReplyingTo({ id: c.id, full_name: c.full_name })}
                        onLike={() => handleLikeComment(r.id)}
                        onMenu={() => setMenuKomentar(r)}
                        onEdit={(text) => handleEditComment(r, text)}
                        onCancelEdit={() => setSedangUbah(null)}
                      />
                    </View>
                  ))}
                </View>
              ))}
            </View>
          )}
        </View>
      </View>

    </KeyboardAwareScrollView>
    {/* SENGAJA overlay biasa di tree yang sama, BUKAN <Modal> - lihat
        catatan panjang di AccountSwitcher.tsx (window Modal Android
        bikin nav bar HP tidak konsisten). */}
    {menuKomentar && (
      <LembarBawah judul="Tanggapi komentar ini" onTutup={() => setMenuKomentar(null)}>
        {aksiUntuk(menuKomentar, { id: menuKomentar.parent_comment_id ?? menuKomentar.id, full_name: comments.find((k) => k.id === (menuKomentar.parent_comment_id ?? menuKomentar.id))?.full_name ?? menuKomentar.full_name }).map(({ kunci, label, Ikon, bahaya, jalankan }) => (
          <Pressable key={kunci} onPress={() => { setMenuKomentar(null); jalankan(); }} className="flex-row items-center gap-4 px-5 py-3.5 active:bg-muted">
            <Ikon size={20} color={bahaya ? "#ef4444" : colors.foreground} />
            <Text className={`text-sm ${bahaya ? "text-red-500" : "text-foreground"}`}>{label}</Text>
          </Pressable>
        ))}
      </LembarBawah>
    )}
    {pilihAkunTerbuka && akunDasar && akunLain && (
      <LembarBawah judul="Berkomentar sebagai" onTutup={() => setPilihAkunTerbuka(false)}>
        {[akunDasar, akunLain].map((a) => (
          <Pressable key={a.id} onPress={() => { setKomentarSebagai(a.id); setPilihAkunTerbuka(false); }} className="flex-row items-center gap-3 px-5 py-3 active:bg-muted">
            <AvatarKecil akun={a} ukuran={36} />
            <View className="flex-1">
              <Text className="text-sm font-medium text-foreground" numberOfLines={1}>{a.fullName}</Text>
              <Text className="text-[11px] text-muted-foreground">{jenisAkun(a.role)}</Text>
            </View>
            {a.id === akunKomentar?.id && <Check size={18} color={colors.primary} />}
          </Pressable>
        ))}
      </LembarBawah>
    )}
    {toast && (
      <View className="absolute left-4 right-4 flex-row items-center justify-between gap-3 rounded-md bg-foreground px-4 py-2.5" style={{ bottom: 96 + insets.bottom, zIndex: 70, elevation: 70 }}>
        <Text className="text-sm text-background flex-1">{toast.teks}</Text>
        {toast.urungkan && <Pressable onPress={toast.urungkan}><Text className="text-sm font-semibold text-background underline">Urungkan</Text></Pressable>}
      </View>
    )}
    {!!lightbox && (
      <View className="absolute inset-0" style={{ zIndex: 50, elevation: 50 }}>
        <Pressable className="flex-1 bg-black/90 items-center justify-center p-4" onPress={() => setLightbox(null)}>
        <Pressable className="absolute top-10 right-4" onPress={() => setLightbox(null)}><X size={28} color="#fff" /></Pressable>
        <Image key={reloadGen} source={{ uri: lightbox }} className="w-full h-2/3" resizeMode="contain" />
      </Pressable>
      </View>
    )}
    </>
  );
}
