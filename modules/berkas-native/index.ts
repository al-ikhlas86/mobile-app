import { requireOptionalNativeModule } from "expo";

// Jembatan ke modul Android (android/.../BerkasNativeModule.kt). "Optional": bila modul tidak ada di binari (mis. pratinjau
// pengembangan), hasilnya null dan pemanggil memakai jalan cadangan.
export interface ModulBerkasNative {
  /** null = Android lama (< 10). diberitahu = notifikasi "unduhan selesai" muncul. */
  simpanKeUnduhan(uri: string, nama: string, mime: string): Promise<{ uri: string; diberitahu: boolean } | null>;
  /** Buka content:// dengan aplikasi di HP; false = tidak ada aplikasi yang cocok. */
  buka(uri: string, mime: string): Promise<boolean>;
  unduhLewatSistem(url: string, nama: string): Promise<boolean>;
}

export default requireOptionalNativeModule<ModulBerkasNative>("BerkasNative");
