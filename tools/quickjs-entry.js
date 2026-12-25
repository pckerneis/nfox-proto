import { newQuickJSWASMModuleFromVariant } from "quickjs-emscripten-core";
import variant from "@jitl/quickjs-singlefile-browser-release-sync";
export const load = () => newQuickJSWASMModuleFromVariant(variant);
