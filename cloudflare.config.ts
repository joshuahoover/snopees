import { defineConfig } from "cf/config";

export default defineConfig({
	accountId: "a7d0070447e36be30282cae818cdb3d3",
	worker: {
		name: "snopees",
		compatibilityDate: "2026-12-23",
		domains: ["snopees.com"],
		assets: {
			htmlHandling: "auto-trailing-slash",
			notFoundHandling: "none",
		},
		workersDev: true,
	},
});
