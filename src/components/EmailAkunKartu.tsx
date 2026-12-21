import React, { useState } from "react";
import { View, Text, Pressable } from "react-native";
import { Mail, ChevronRight } from "lucide-react-native";
import { Button } from "./ui/Button";
import { Input } from "./ui/Input";
import { useThemeColors } from "../context/ThemeContext";
import { api } from "../services/api";

interface Props {
  email: string | null;
  terverifikasi: boolean;
  // Dipanggil setelah email baru terverifikasi, membawa alamat yang tersimpan.
  onSelesai: (email: string) => void;
}

// Tambah/ganti email akun. Email dipakai untuk menerima kode OTP (atur/lupa kata sandi).
// Dua langkah: kirim kode ke email baru (butuh kata sandi saat ini), lalu ketik kode itu.
export function EmailAkunKartu({ email, terverifikasi, onSelesai }: Props) {
  const colors = useThemeColors();
  const [buka, setBuka] = useState(false);
  const [langkah, setLangkah] = useState<"isi" | "kode">("isi");
  const [emailBaru, setEmailBaru] = useState("");
  const [sandi, setSandi] = useState("");
  const [kode, setKode] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState("");
  const [info, setInfo] = useState("");

  const tutup = () => { setBuka(false); setLangkah("isi"); setEmailBaru(""); setSandi(""); setKode(""); setGalat(""); setInfo(""); };

  const kirimKode = async () => {
    if (!emailBaru.trim() || !sandi) { setGalat("Isi email dan kata sandi akun Anda."); return; }
    setGalat(""); setSibuk(true);
    const res: any = await api.emailMintaKode(emailBaru.trim(), sandi);
    setSibuk(false);
    if (res?.success) { setLangkah("kode"); setInfo(res.message ?? "Kode dikirim."); setSandi(""); }
    else setGalat(res?.message ?? res?.error ?? "Gagal mengirim kode.");
  };

  const konfirmasi = async () => {
    if (!/^\d{6}$/.test(kode.trim())) { setGalat("Kode terdiri dari 6 angka."); return; }
    setGalat(""); setSibuk(true);
    const res: any = await api.emailKonfirmasi(kode.trim());
    setSibuk(false);
    if (res?.success) { const e = String(res.email ?? emailBaru.trim()); tutup(); onSelesai(e); }
    else setGalat(res?.message ?? res?.error ?? "Kode salah.");
  };

  return (
    <View>
      <Pressable onPress={() => (buka ? tutup() : setBuka(true))} className="flex-row items-center gap-3 py-1">
        <View className="w-8 h-8 rounded-md bg-green-50 dark:bg-green-900/10 items-center justify-center"><Mail size={16} color="#16a34a" /></View>
        <View className="flex-1">
          <Text className="text-sm font-medium text-foreground">{email ? "Ganti Email" : "Tambah Email"}</Text>
          <Text className="text-xs text-muted-foreground" numberOfLines={1}>
            {email ? `${email}${terverifikasi ? "" : " (belum diverifikasi)"}` : "Dipakai untuk menerima kode OTP"}
          </Text>
        </View>
        <ChevronRight size={16} color={colors.mutedForeground} />
      </Pressable>

      {buka && (
        <View className="gap-3 pt-3 pb-1">
          {langkah === "isi" ? (
            <>
              <Input placeholder="email@contoh.com" value={emailBaru} onChangeText={setEmailBaru} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
              <Input placeholder="Kata sandi akun saat ini" value={sandi} onChangeText={setSandi} secureTextEntry />
              {!!galat && <Text className="text-sm text-red-600 dark:text-red-400">{galat}</Text>}
              <Button fullWidth onPress={kirimKode} loading={sibuk}>Kirim Kode ke Email</Button>
            </>
          ) : (
            <>
              {!!info && <Text className="text-sm text-green-600 dark:text-green-400">{info}</Text>}
              <Input placeholder="6 digit kode dari email" value={kode} onChangeText={setKode} keyboardType="number-pad" maxLength={6} />
              {!!galat && <Text className="text-sm text-red-600 dark:text-red-400">{galat}</Text>}
              <Button fullWidth onPress={konfirmasi} loading={sibuk}>Verifikasi</Button>
              <Pressable onPress={() => { setLangkah("isi"); setGalat(""); setKode(""); }}><Text className="text-sm text-primary text-center font-medium">Ubah email</Text></Pressable>
            </>
          )}
        </View>
      )}
    </View>
  );
}
