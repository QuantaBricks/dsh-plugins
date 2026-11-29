var e = e || { env: {} }, t = t || window;
import { t as n } from "./chunk-pUXyAfs8.mjs";
//#region ../node_modules/ajv/dist/runtime/ucs2length.js
var r = /* @__PURE__ */ n(((e) => {
	Object.defineProperty(e, "__esModule", { value: !0 });
	function t(e) {
		let t = e.length, n = 0, r = 0, i;
		for (; r < t;) n++, i = e.charCodeAt(r++), i >= 55296 && i <= 56319 && r < t && (i = e.charCodeAt(r), (i & 64512) == 56320 && r++);
		return n;
	}
	e.default = t, t.code = "require(\"ajv/dist/runtime/ucs2length\").default";
}));
//#endregion
export default r();

