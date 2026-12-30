/**
 * What the network the device uses now costs the student (`modules/data-use`): mobile data and hotspots are metered, Low Data Mode
 * and Android's Data Saver are saving. "free" where nothing can tell: the web, and a binary from before runtime 11.
 */
import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";
import type { DataUse } from "../services/dataUse";

interface DataUseModule {
  now(): DataUse;
}

const native = Platform.OS === "web" ? null : requireOptionalNativeModule<DataUseModule>("DataUse");

export const nativeDataUse = (): DataUse => native?.now() ?? "free";
