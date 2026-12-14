import { requireOptionalNativeModule } from "expo";

// Jembatan ke modul Android (android/.../BerkasNativeModule.kt). "Optional": bila modul tidak ada di binari (mis. pratinjau
// pengembangan), hasilnya null dan pemanggil memakai jalan cadangan.
export interface ModulBerkasNative {
  jumlahHalaman(uri: string): Promise<number>;
  renderHalaman(uri: string, indeks: number, lebar: number): Promise<string>;
  simpanKeUnduhan(uri: string, nama: string, mime: string): Promise<boolean>;
  unduhLewatSistem(url: string, nama: string): Promise<boolean>;
  cetakPdf(uri: string, nama: string): Promise<void>;
}

export default requireOptionalNativeModule<ModulBerkasNative>("BerkasNative");
