import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const TEMPLATE_PATH = path.join(ROOT, "public", "move-fast-and-break-things.html");
const PUBLIC_DIR = path.join(ROOT, "public");
const SITE_ORIGIN = "https://snopees.com";

// All preset badge URLs verified 200 OK against mediaproxy.snopes.com.
const RATINGS = {
	"True": {
		slug: "true",
		image: "https://mediaproxy.snopes.com/width/200/https://media.snopes.com/2018/03/rating-true.png",
	},
	"Mostly True": {
		slug: "mostly-true",
		image: "https://mediaproxy.snopes.com/width/200/https://media.snopes.com/2018/03/rating-mostly-true-new.png",
	},
	"Mixture": {
		slug: "mixture",
		image: "https://mediaproxy.snopes.com/width/200/https://media.snopes.com/2018/03/rating-mixture.png",
	},
	"Mostly False": {
		slug: "mostly-false",
		image: "https://mediaproxy.snopes.com/width/200/https://media.snopes.com/2018/03/rating-mostly-false.png",
	},
	"False": {
		slug: "false",
		image: "https://mediaproxy.snopes.com/width/200/https://media.snopes.com/2018/03/rating-false.png",
	},
	"Unproven": {
		slug: "unproven",
		image: "https://mediaproxy.snopes.com/width/200/https://media.snopes.com/2018/03/rating-unproven.png",
	},
	"Correct Attribution": {
		slug: "correct-attribution",
		image: "https://mediaproxy.snopes.com/width/200/https://media.snopes.com/2018/03/rating-correctly-attributed.png",
	},
	"Misattributed": {
		slug: "misattributed",
		image: "https://mediaproxy.snopes.com/width/200/https://media.snopes.com/2018/03/rating-misattributed.png",
	},
	"Legend": {
		slug: "legend",
		image: "https://mediaproxy.snopes.com/width/200/https://media.snopes.com/2018/03/rating-legend.png",
	},
	"Labeled Satire": {
		slug: "labeled-satire",
		image: "https://mediaproxy.snopes.com/width/200/https://media.snopes.com/2019/08/snopes-rating-icon-satire_4x.png",
	},
	"Outdated": {
		slug: "outdated",
		image: "https://mediaproxy.snopes.com/width/200/https://media.snopes.com/2018/03/rating-outdated.png",
	},
	"Scam": {
		slug: "scam",
		image: "https://mediaproxy.snopes.com/width/200/https://media.snopes.com/2018/03/rating-scam.png",
	},
	"Miscaptioned": {
		slug: "miscaptioned",
		image: "https://mediaproxy.snopes.com/width/200/https://media.snopes.com/2018/03/rating-miscaptioned.png",
	},
};

function escapeHtml(str) {
	return String(str)
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#39;");
}

function slugify(str) {
	return String(str)
		.toLowerCase()
		.trim()
		.replace(/['’"]/g, "")
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");
}

function isRemoteUrl(value) {
	return /^https?:\/\//i.test(value);
}

function resolveDate(raw) {
	const trimmed = (raw || "").trim();
	const date = trimmed ? new Date(trimmed) : new Date();
	if (Number.isNaN(date.getTime())) {
		throw new Error(`Invalid publishDate: "${raw}". Use YYYY-MM-DD or a parseable date like "December 23, 2026".`);
	}
	// If user passed YYYY-MM-DD, avoid UTC midnight shifting back a day in display.
	const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
	const displayDate = ymd
		? new Date(Date.UTC(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]), 12, 0, 0))
		: date;

	const display = new Intl.DateTimeFormat("en-US", {
		month: "long",
		day: "numeric",
		year: "numeric",
		timeZone: "UTC",
	}).format(displayDate);

	const iso = displayDate.toISOString().replace(/\.\d{3}Z$/, "Z");
	const ogTime = iso.replace("T", " ").replace("Z", "");
	return { display, iso, ogTime };
}

function replaceOnce(html, target, replacement, label) {
	if (target instanceof RegExp) {
		const matches = html.match(new RegExp(target.source, target.flags.includes("g") ? target.flags : `${target.flags}g`));
		if (!matches || matches.length !== 1) {
			throw new Error(`Template anchor mismatch for "${label}" (matched ${matches ? matches.length : 0} times).`);
		}
		return html.replace(target, () => replacement);
	}
	const count = html.split(target).length - 1;
	if (count !== 1) {
		throw new Error(`Template anchor mismatch for "${label}" (matched ${count} times).`);
	}
	return html.replace(target, () => replacement);
}

function resolveAsset(value, slug, label, plannedCopies, dryRun) {
	if (!value) return null;
	if (isRemoteUrl(value)) {
		return { webPath: value, absoluteUrl: value };
	}
	if (value.startsWith("/")) {
		const normalized = value;
		return { webPath: normalized, absoluteUrl: `${SITE_ORIGIN}${normalized}` };
	}
	const absSource = path.resolve(process.cwd(), value);
	if (!existsSync(absSource)) {
		throw new Error(`${label} file not found: ${absSource}`);
	}
	const ext = path.extname(absSource).toLowerCase();
	const base = slugify(path.basename(absSource, ext)) || "image";
	const destFileName = `${base}${ext}`;
	const destDir = path.join(PUBLIC_DIR, "images", slug);
	const destPath = path.join(destDir, destFileName);
	const webPath = `/images/${slug}/${destFileName}`;
	plannedCopies.push({ from: absSource, to: destPath, dir: destDir });
	if (!dryRun) {
		mkdirSync(destDir, { recursive: true });
		copyFileSync(absSource, destPath);
	}
	return { webPath, absoluteUrl: `${SITE_ORIGIN}${webPath}` };
}

function renderParagraphs(items) {
	return items
		.map((item) => item.trim())
		.filter(Boolean)
		.map((item) => (item.startsWith("<") ? item : `<p>${escapeHtml(item)}</p>`))
		.join("\n\n");
}

function renderSources(items) {
	return items
		.map((item) => item.trim())
		.filter(Boolean)
		.map((item) => {
			if (item.startsWith("<")) return item;
			// Auto-link bare http(s) URLs at the end or inside plain text sources.
			const escaped = escapeHtml(item).replace(
				/(https?:\/\/[^\s<]+[^\s<.,;)"'])/g,
				'<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>',
			);
			return `<p>${escaped}</p>`;
		})
		.join("\n");
}

function parseArgs(argv) {
	const flags = { overwrite: false, dryRun: false, jsonPath: null };
	for (const arg of argv) {
		if (arg === "--overwrite") flags.overwrite = true;
		else if (arg === "--dry-run") flags.dryRun = true;
		else if (arg === "--help" || arg === "-h") {
			console.log(`Usage:
  npm run new-page                           Interactive wizard
  npm run new-page -- <path/to/page.json>    Generate from a JSON file

Options:
  --overwrite   Overwrite public/<slug>.html if it already exists
  --dry-run     Validate and preview output without writing files`);
			process.exit(0);
		} else if (arg.startsWith("-")) {
			throw new Error(`Unknown option: ${arg}`);
		} else {
			flags.jsonPath = arg;
		}
	}
	return flags;
}

async function promptForData() {
	const rl = createInterface({ input: process.stdin, output: process.stdout });
	const ask = async (label, defaultValue = "") => {
		const suffix = defaultValue ? ` [${defaultValue}]` : "";
		const ans = (await rl.question(`${label}${suffix}: `)).trim();
		return ans || defaultValue;
	};
	const askMultiline = async (label) => {
		console.log(`${label} (blank line to finish):`);
		const lines = [];
		while (true) {
			const line = await rl.question("> ");
			if (!line.trim()) break;
			lines.push(line);
		}
		return lines;
	};

	try {
		const headline = await ask("Headline");
		if (!headline) throw new Error("Headline is required.");
		const slug = slugify(await ask("URL slug", slugify(headline)));
		if (!slug) throw new Error("Slug is required.");
		const subheader = await ask("Subheader");
		const author = await ask("Author name", "Jordan Lies");
		const authorBio = await ask("Author bio", `${author} is a Senior Reporter who has been with Snopees since 2016.`);
		const today = new Date().toISOString().slice(0, 10);
		const publishDate = await ask("Publish date (YYYY-MM-DD or text)", today);

		const ratingNames = Object.keys(RATINGS);
		console.log("Rating options:");
		ratingNames.forEach((name, idx) => console.log(`  ${idx + 1}. ${name}`));
		console.log(`  ${ratingNames.length + 1}. Custom`);
		const ratingChoice = await ask("Choose rating number or type label", "1");
		const idx = Number(ratingChoice);
		let rating;
		let ratingImage = "";
		if (Number.isInteger(idx) && idx >= 1 && idx <= ratingNames.length) {
			rating = ratingNames[idx - 1];
		} else if (idx === ratingNames.length + 1) {
			rating = await ask("Custom rating label");
			ratingImage = await ask("Custom rating badge image (local path or URL)");
		} else {
			rating = ratingChoice;
			if (!RATINGS[rating]) {
				ratingImage = await ask("Custom rating badge image (local path or URL)");
			}
		}

		const mainImage = await ask("Main image (local path or https:// URL)");
		if (!mainImage) throw new Error("Main image is required.");
		const mainImageCaption = await ask("Main image caption/credit", "");
		const previewImage = await ask("Preview/unfurl image for Slack & social (blank = same as main)", "");
		const claim = await ask("Claim");
		if (!claim) throw new Error("Claim is required.");
		const body = await askMultiline("Main text paragraphs (plain text or <p>/HTML lines)");
		const sources = await askMultiline("Sources (one per line, plain text or HTML)");
		const tagsRaw = await ask("Tags (comma-separated, optional)", "");
		const tags = tagsRaw
			.split(",")
			.map((t) => t.trim())
			.filter(Boolean);
		const category = await ask("Category (optional)", "Fact Check");

		return {
			slug,
			headline,
			subheader,
			author,
			authorBio,
			publishDate,
			rating,
			...(ratingImage ? { ratingImage } : {}),
			mainImage,
			mainImageCaption,
			...(previewImage ? { previewImage } : {}),
			claim,
			body,
			sources,
			tags,
			category,
		};
	} finally {
		rl.close();
	}
}

function buildPage(template, input, { dryRun }) {
	const slug = slugify(input.slug || input.headline || "");
	if (!slug) throw new Error("Missing required field: slug (or headline).");
	if (!input.headline) throw new Error("Missing required field: headline.");
	if (!input.claim) throw new Error("Missing required field: claim.");
	if (!input.mainImage) throw new Error("Missing required field: mainImage.");

	const headline = input.headline.trim();
	const subheader = (input.subheader || "").trim();
	const author = (input.author || "Jordan Lies").trim();
	const authorSlug = slugify(author) || "staff";
	const authorBio = (input.authorBio || `${author} is a Senior Reporter who has been with Snopees since 2016.`).trim();
	const category = (input.category || "Fact Check").trim();
	const claim = input.claim.trim();
	const ratingLabel = (input.rating || "True").trim();
	const presetRating = RATINGS[ratingLabel];
	const ratingSlug = presetRating ? presetRating.slug : slugify(ratingLabel);
	const bodyItems = Array.isArray(input.body) ? input.body : typeof input.body === "string" ? input.body.split(/\n{2,}/) : [];
	const sourceItems = Array.isArray(input.sources) ? input.sources : typeof input.sources === "string" ? input.sources.split(/\n+/) : [];
	const tags = Array.isArray(input.tags) ? input.tags.map((t) => String(t).trim()).filter(Boolean) : [];
	const pageUrl = `${SITE_ORIGIN}/${slug}`;
	const dateInfo = resolveDate(input.publishDate);

	const plannedCopies = [];
	const mainImg = resolveAsset(input.mainImage, slug, "mainImage", plannedCopies, dryRun);
	const previewImg = input.previewImage
		? resolveAsset(input.previewImage, slug, "previewImage", plannedCopies, dryRun)
		: mainImg;
	const ratingImg = input.ratingImage
		? resolveAsset(input.ratingImage, slug, "ratingImage", plannedCopies, dryRun)
		: presetRating
			? { webPath: presetRating.image, absoluteUrl: presetRating.image }
			: (() => {
					throw new Error(
						`Unknown rating "${ratingLabel}". Choose one of: ${Object.keys(RATINGS).join(", ")}, or provide "ratingImage".`,
					);
				})();
	const sidebarImg = input.sidebarImage
		? resolveAsset(input.sidebarImage, slug, "sidebarImage", plannedCopies, dryRun)
		: { webPath: "/move-fast-and-break-things_files/crunchyrollin.jpg", absoluteUrl: `${SITE_ORIGIN}/move-fast-and-break-things_files/crunchyrollin.jpg` };

	const mainImageCaption = (input.mainImageCaption || "").trim();
	const encodedUrl = encodeURIComponent(pageUrl);
	const encodedTweet = encodeURIComponent(headline);

	const articleLd = {
		"@context": "http://schema.org",
		"@type": "Article",
		headline,
		url: pageUrl,
		thumbnailUrl: previewImg.absoluteUrl,
		alternativeHeadline: subheader,
		dateCreated: dateInfo.iso,
		datePublished: dateInfo.iso,
		dateModified: dateInfo.iso,
		articleSection: category,
		image: [previewImg.absoluteUrl],
		author: {
			"@context": "http://schema.org/",
			"@type": "Person",
			name: author,
			jobTitle: "Author",
			description: authorBio,
			url: `${SITE_ORIGIN}/author/${authorSlug}`,
			sameAs: [],
		},
		publisher: {
			"@type": "Organization",
			name: "Snopees.com",
			logo: {
				"@type": "ImageObject",
				url: `${SITE_ORIGIN}/move-fast-and-break-things_files/logo-main.png`,
			},
		},
		mainEntityOfPage: {
			"@type": "WebPage",
			"@id": pageUrl,
		},
		keywords: tags.join(", "),
		description: claim,
	};

	const claimReviewLd = {
		"@context": "http://schema.org",
		"@type": "ClaimReview",
		datePublished: dateInfo.iso,
		url: pageUrl,
		author: {
			"@context": "http://schema.org/",
			"@type": "Organization",
			url: SITE_ORIGIN,
			logo: {
				"@type": "ImageObject",
				inLanguage: "en-US",
				"@id": `${SITE_ORIGIN}/move-fast-and-break-things_files/logo-main.png`,
				url: `${SITE_ORIGIN}/move-fast-and-break-things_files/logo-main.png`,
				caption: "Snopees.com",
			},
		},
		claimReviewed: claim,
		reviewRating: {
			"@type": "Rating",
			alternateName: ratingLabel,
		},
		itemReviewed: {
			"@type": "CreativeWork",
		},
	};

	let html = template;

	// Normalize relative shared asset paths so pages work reliably from any route.
	html = html.replaceAll("move-fast-and-break-things_files/", "/move-fast-and-break-things_files/");

	// Analytics config line.
	html = replaceOnce(
		html,
		/gtag\('config', 'G-Q9SR89WW85', \{[^}]*\}\);/,
		`gtag('config', 'G-Q9SR89WW85', ${JSON.stringify({ snopes_author_1: author, snopes_editor: "N/A", snopes_category_1: category })});`,
		"gtag config",
	);

	// Title, description, canonical.
	html = replaceOnce(html, /<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(headline)} | Snopees.com</title>`, "title");
	html = replaceOnce(
		html,
		/<meta name="description" content="[^"]*">/,
		`<meta name="description" content="${escapeHtml(subheader || claim)}">`,
		"meta description",
	);
	html = replaceOnce(
		html,
		/<link rel="canonical" href="[^"]*">/,
		`<link rel="canonical" href="${escapeHtml(pageUrl)}">`,
		"canonical",
	);

	// JSON-LD Article & ClaimReview.
	html = replaceOnce(
		html,
		/<!-- article structured data -->\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/,
		`<!-- article structured data -->\n<script type="application/ld+json">\n${JSON.stringify(articleLd, null, 4)}\n</script>`,
		"article ld+json",
	);
	html = replaceOnce(
		html,
		/<!-- claim_review structured data -->\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/,
		`<!-- claim_review structured data -->\n<script type="application/ld+json">\n${JSON.stringify(claimReviewLd, null, 4)}\n</script>`,
		"claim_review ld+json",
	);

	// Twitter & OpenGraph meta tags (critical for Slack / social unfurls).
	html = replaceOnce(html, /<meta property="twitter:title" content="[^"]*">/, `<meta property="twitter:title" content="${escapeHtml(headline)}">`, "twitter:title");
	html = replaceOnce(html, /<meta property="twitter:description" content="[^"]*">/, `<meta property="twitter:description" content="${escapeHtml(subheader || claim)}">`, "twitter:description");
	html = replaceOnce(html, /<meta property="twitter:image" content="[^"]*">/, `<meta property="twitter:image" content="${escapeHtml(previewImg.absoluteUrl)}">`, "twitter:image");
	html = replaceOnce(html, /<meta property="twitter:site" content="[^"]*">/, `<meta property="twitter:site" content="@snopees">`, "twitter:site");
	html = replaceOnce(html, /<meta property="twitter:creator" content="[^"]*">/, `<meta property="twitter:creator" content="@snopees">`, "twitter:creator");

	html = replaceOnce(html, /<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${escapeHtml(headline)}">`, "og:title");
	html = replaceOnce(html, /<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${escapeHtml(subheader || claim)}">`, "og:description");
	html = replaceOnce(html, /<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${escapeHtml(previewImg.absoluteUrl)}">`, "og:image");
	html = replaceOnce(html, /<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${escapeHtml(pageUrl)}">`, "og:url");

	html = replaceOnce(html, /<meta property="article:published_time" content="[^"]*">/, `<meta property="article:published_time" content="${escapeHtml(dateInfo.ogTime)}">`, "article:published_time");
	html = replaceOnce(html, /<meta property="article:modified_time" content="[^"]*">/, `<meta property="article:modified_time" content="${escapeHtml(dateInfo.ogTime)}">`, "article:modified_time");
	html = replaceOnce(html, /<meta property="article:author" content="[^"]*">/, `<meta property="article:author" content="${escapeHtml(author)}">`, "article:author");
	html = replaceOnce(html, /<meta property="article:section" content="[^"]*">/, `<meta property="article:section" content="${escapeHtml(category)}">`, "article:section");
	html = replaceOnce(
		html,
		/<meta property="article:tag" content="Facebook">\s*<meta property="article:tag" content="Matt Hoey">/,
		tags.map((t) => `<meta property="article:tag" content="${escapeHtml(t)}">`).join("\n        "),
		"article:tag",
	);

	// window.snopes_config categories/tags.
	html = replaceOnce(html, /categories\s*:\s*\["Technology"\],/, `categories       : ${JSON.stringify([category])},`, "snopes_config categories");
	html = replaceOnce(html, /tags\s*:\s*\["Facebook","Matt Hoey"\],/, `tags             : ${JSON.stringify(tags)},`, "snopes_config tags");

	// Headline, subheader, top author, publish date.
	html = replaceOnce(
		html,
		/<section class="title-container">[\s\S]*?<\/section>/,
		`<section class="title-container">
					<h1>${escapeHtml(headline)}</h1>
					<h2>${escapeHtml(subheader)}</h2>

					<div class="author-container author-app-wrapper">
						<div class="author_info_wrapper">
							<div class="author_box">
								<div class="top_author_name_box">
									<div class="author_wrap">
										<h3 class="author_name">
											<a class="author_link" href="#author-bio">${escapeHtml(author)}</a>
										</h3>
									</div>
								</div>
							</div>

							<div class="published_date">
								<h3 class="publish_date">Published ${escapeHtml(dateInfo.display)}</h3>
							</div>
						</div>
					</div>
				</section>`,
		"title-container",
	);

	// Cover/main image & caption.
	const captionHtml = mainImageCaption
		? `<strong class="article_img_desc">\n\t\t\t\t\t\t<span>${escapeHtml(mainImageCaption)}</span>\n\t\t\t\t\t</strong>`
		: "";
	html = replaceOnce(
		html,
		/<section class="cover-wrapper">[\s\S]*?<\/section>/,
		`<section class="cover-wrapper">
					<div class="outer_img_cont">
						<div class="article_img">
							<img id="cover-main" src="${escapeHtml(mainImg.webPath)}" alt="${escapeHtml(mainImageCaption || headline)}">
						</div>
					</div>
					${captionHtml}
				</section>`,
		"cover-wrapper",
	);

	// Share button URLs/text.
	html = html.replaceAll(
		"https%3A%2F%2Fwww.snopes.com%2Ffact-check%2Fmove-fast-break-things-facebook-motto%2F",
		encodedUrl,
	);
	html = html.replaceAll(
		"Did+Mark+Zuckerberg+Say%2C+%27Move+Fast+And+Break+Things%27%3F",
		encodedTweet,
	);

	// Claim & rating block.
	html = replaceOnce(
		html,
		/<div class="claim_cont">[\s\S]*?<\/div>/,
		`<div class="claim_cont">\n\t\t\t\t\t\t\t\t\t\t\t${escapeHtml(claim)}\n\t\t\t\t\t\t\t\t\t\t</div>`,
		"claim_cont",
	);
	html = replaceOnce(
		html,
		/<div class="rating_wrapper">[\s\S]*?<\/div>\s*<div class="outer_fact_check_context">/,
		`<div class="rating_wrapper">
											<span class="wrapper_title">Rating:</span>

											<a class="rating_link_wrapper" href="https://www.snopes.com/fact-check/rating/${escapeHtml(ratingSlug)}" target="_self">
												<div class="rating_img_wrap">
													<img class="lazy-image" src="${escapeHtml(ratingImg.webPath)}" data-src="${escapeHtml(ratingImg.webPath)}" alt="${escapeHtml(ratingLabel)}">
												</div>

												<div class="rating_title_wrap">
													${escapeHtml(ratingLabel)}
													<div class="about_this_rating">
														<p>About this rating <svg class="click_to_next_page_logo" role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512">
  <path fill="currentColor" d="M280 80C266.7 80 256 69.25 256 56C256 42.75 266.7 32 280 32H424C437.3 32 448 42.75 448 56V200C448 213.3 437.3 224 424 224C410.7 
  224 400 213.3 400 200V113.9L200.1 312.1C191.6 322.3 176.4 322.3 167 312.1C157.7 303.6 157.7 288.4 167 279L366.1 80H280zM0 120C0 89.07 25.07 64 56 64H168C181.3 
  64 192 74.75 192 88C192 101.3 181.3 112 168 112H56C51.58 112 48 115.6 48 120V424C48 428.4 51.58 432 56 432H360C364.4 432 368 428.4 368 424V312C368 298.7 378.7 
  288 392 288C405.3 288 416 298.7 416 312V424C416 454.9 390.9 480 360 480H56C25.07 480 0 454.9 0 424V120z"></path>
</svg></p>
													</div>
												</div>
											</a>
										</div>

										<div class="outer_fact_check_context">`,
		"rating_wrapper",
	);

	// Hidden article URL & main body text after claim.
	html = replaceOnce(
		html,
		/<input type="hidden" id="article_url" value="[^"]*">[\s\S]*?<\/article>/,
		`<input type="hidden" id="article_url" value="/${escapeHtml(slug)}/">\n\n${renderParagraphs(bodyItems)}\n\n\t\t\t\t\t\t</article>`,
		"article body",
	);

	// Sources section.
	html = replaceOnce(
		html,
		/<div id="sources_rows">[\s\S]*?<\/div>/,
		`<div id="sources_rows">\n${renderSources(sourceItems)}\n\t\t\t\t\t\t\t\t</div>`,
		"sources_rows",
	);

	// Bottom author bio card.
	html = replaceOnce(
		html,
		/<section class="author-container">[\s\S]*?<\/section>/,
		`<section class="author-container" id="author-bio">
							<div class="author_name_box">
								<h3 class="author_name">
									<a class="author_link" href="#author-bio">By ${escapeHtml(author)}</a>
								</h3>
							</div>

							<div class="author_bio">
								<p>${escapeHtml(authorBio)}</p>
							</div>
						</section>`,
		"bottom author-container",
	);

	// Tags section.
	const tagSectionHtml = tags.length
		? `<div id="tag_section">
								<h2>Article Tags</h2>

								<div class="tag_wrapper">
									${tags.map((t) => `<span class="tag_button">${escapeHtml(t)}</span>`).join("\n\t\t\t\t\t\t\t\t\t")}
								</div>
							</div>`
		: "";
	html = replaceOnce(
		html,
		/<div id="tag_section">[\s\S]*?<\/div>\s*<\/div>/,
		tagSectionHtml,
		"tag_section",
	);

	// Optional sidebar ad image override.
	if (input.sidebarImage) {
		html = replaceOnce(
			html,
			'<div class="htlad-snopes_dt_inview"><img src="/move-fast-and-break-things_files/crunchyrollin.jpg"></div>',
			`<div class="htlad-snopes_dt_inview"><img src="${escapeHtml(sidebarImg.webPath)}"></div>`,
			"sidebar ad image",
		);
	}

	return { slug, html, pageUrl, plannedCopies };
}

async function main() {
	const flags = parseArgs(process.argv.slice(2));
	const template = readFileSync(TEMPLATE_PATH, "utf8");

	let input;
	if (flags.jsonPath) {
		const fullPath = path.resolve(process.cwd(), flags.jsonPath);
		input = JSON.parse(readFileSync(fullPath, "utf8"));
	} else {
		input = await promptForData();
	}

	const { slug, html, pageUrl, plannedCopies } = buildPage(template, input, flags);
	const outPath = path.join(PUBLIC_DIR, `${slug}.html`);

	if (existsSync(outPath) && !flags.overwrite) {
		throw new Error(`${outPath} already exists. Pass --overwrite to replace it.`);
	}

	if (flags.dryRun) {
		console.log(`Dry run OK:`);
		console.log(`  Would write: public/${slug}.html (${html.length} bytes)`);
		for (const c of plannedCopies) {
			console.log(`  Would copy:  ${path.relative(ROOT, c.from)} -> ${path.relative(ROOT, c.to)}`);
		}
		console.log(`  URL:         ${pageUrl}`);
		return;
	}

	writeFileSync(outPath, html, "utf8");
	console.log(`Created: public/${slug}.html`);
	for (const c of plannedCopies) {
		console.log(`Copied:  ${path.relative(ROOT, c.to)}`);
	}
	console.log(`URL:     ${pageUrl}`);
	console.log(`\nNext step — publish to snopees.com:`);
	console.log(`  npm run deploy`);
	console.log(`  # and save to Git:`);
	console.log(`  git add public/${slug}.html${plannedCopies.length ? ` public/images/${slug}` : ""} && git commit -m "Add ${slug}" && git push origin main`);
}

main().catch((err) => {
	console.error(`Error: ${err.message}`);
	process.exit(1);
});
