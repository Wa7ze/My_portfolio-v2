import type { Project } from './types';

/**
 * Projects in display order. Helpdesk and Outfitly are verbatim from legacy
 * lib/data/portfolio_content.dart; Job Applier was added on 2026-12-06. Only these three are shown
 * (user decision 2026-12-06; the removed projects stay in git history). Summaries and overviews are
 * localized (user decision 2026-12-06); titles and tags stay as written (names and technologies).
 */
export const projects: Project[] = [
  {
    slug: 'helpdesk-system',
    title: 'Helpdesk & Inventory Management System',
    summary: {
      en: 'Production FastAPI + React helpdesk and inventory platform serving ~300 daily users, with ticket approval workflows, device inventory, and activity tracking, built and shipped solo end-to-end.',
      ar: 'منصة دعم فني وإدارة مخزون تعمل فعلياً بـ FastAPI وReact وتخدم نحو 300 مستخدم يومياً، مع مسارات موافقة على التذاكر وجرد للأجهزة وتتبع للنشاط، بنيتها وأطلقتها بمفردي من البداية إلى النهاية.',
    },
    tags: ['Python', 'FastAPI', 'PostgreSQL', 'React', 'TypeScript'],
    githubUrl: 'https://github.com/Wa7ze',
    cover: 'helpdesk-system/2',
    gallery: ['helpdesk-system/1', 'helpdesk-system/2', 'helpdesk-system/3', 'helpdesk-system/4'],
    overview: {
      en: 'An independent, full-stack helpdesk and inventory system used daily by roughly 300 employees at a real company. The backend is built with Python and FastAPI on PostgreSQL, exposing a REST API for ticketing, device/inventory records, and role-based access control, deployed on Render; the frontend is a React + TypeScript SPA deployed on Netlify. The ticketing module supports full approval workflows (create, edit, close, and approve requests), the inventory module tracks devices with bulk Excel import, and an activity log records changes across the system for auditability. This project demonstrates end-to-end ownership of a production system: API design, relational data modeling, authentication, deployment, and a responsive UI — all shipped and actively used, not just a demo.',
      ar: 'نظام دعم فني ومخزون متكامل بنيته بشكل مستقل، ويستخدمه يومياً نحو 300 موظف في شركة حقيقية. الواجهة الخلفية مبنية بـ Python وFastAPI على PostgreSQL، وتوفر واجهة REST للتذاكر وسجلات الأجهزة والمخزون والتحكم في الصلاحيات حسب الأدوار، ومنشورة على Render؛ أما الواجهة الأمامية فتطبيق React وTypeScript منشور على Netlify. تدعم وحدة التذاكر مسارات موافقة كاملة (إنشاء الطلبات وتعديلها وإغلاقها والموافقة عليها)، وتتتبع وحدة المخزون الأجهزة مع استيراد جماعي من Excel، ويسجل سجل النشاط التغييرات في النظام كله لأغراض التدقيق. يُظهر هذا المشروع امتلاكاً كاملاً لنظام يعمل فعلياً: تصميم الواجهات البرمجية، ونمذجة البيانات العلائقية، والمصادقة، والنشر، وواجهة متجاوبة — كل ذلك مُطلق ومستخدم فعلياً، لا مجرد نموذج تجريبي.',
    },
  },
  {
    slug: 'job-applier',
    title: 'Job Applier',
    summary: {
      en: 'Python bot that watches Arabic/English Telegram job channels, finds the application email in each post, picks the best-matching CV and emails a tailored application, with a local Flask portal to monitor and control it.',
      ar: 'بوت بلغة Python يتابع قنوات الوظائف على تيليجرام بالعربية والإنجليزية، ويستخرج بريد التقديم من كل إعلان، ويختار السيرة الذاتية الأنسب ويرسل طلب تقديم مخصصاً، مع بوابة Flask محلية لمراقبته والتحكم فيه.',
    },
    tags: ['Python', 'Telethon', 'Flask', 'SQLite', 'Playwright', 'Automation'],
    cover: 'job-applier/1',
    gallery: ['job-applier/1', 'job-applier/2', 'job-applier/3', 'job-applier/4', 'job-applier/5'],
    overview: {
      en: 'Job Applier is a personal automation tool I built to apply for jobs posted in Telegram channels. A Telethon bot reads each channel in priority order, finds the application email in the post (or on a page it links to), reads the position, company and city from labelled lines, translating Arabic to English, and applies my skip rules. It then picks the CV whose keywords the post matches best and sends a tailored email with that CV attached, pacing itself in sessions with cooldowns. A resume note lets it pick up exactly where it stopped, so no post is ever applied to twice. A second process, the form filler, reads my Gmail over IMAP for the Google Forms employers send back and fills them with Playwright, submitting only when every required answer is confident. Both are run from a local Flask portal: a live dashboard, a searchable history of every application, form review, and settings validated before they are saved. It has sent over 2,000 applications.',
      ar: 'أداة أتمتة شخصية بنيتها للتقديم على الوظائف المنشورة في قنوات تيليجرام. يقرأ بوت مبني على Telethon القنوات حسب الأولوية، ويجد بريد التقديم في الإعلان أو في الصفحة المرتبطة به، ويستخرج المسمى والشركة والمدينة مع ترجمة العربية إلى الإنجليزية، ثم يطبق قواعد التجاوز. بعدها يختار السيرة الذاتية الأكثر تطابقاً ويرسل بريداً مخصصاً مرفقاً بها، بوتيرة منظمة على جلسات مع فترات راحة، ويحفظ ملاحظة استئناف ليكمل من حيث توقف دون تكرار أي طلب. وتقرأ عملية ثانية بريد Gmail لنماذج Google التي يرسلها أصحاب العمل وتعبئها عبر Playwright، ولا ترسلها إلا عند الثقة بكل إجابة مطلوبة. ويُدار كل ذلك من بوابة Flask محلية: لوحة متابعة حية، وسجل قابل للبحث لكل الطلبات، ومراجعة النماذج، وإعدادات يتم التحقق منها قبل الحفظ. أرسل أكثر من 2,000 طلب.',
    },
  },
  {
    slug: 'outfitly-app',
    title: 'Outfitly App',
    summary: {
      en: 'Cross-platform Flutter wardrobe app with a Django + TensorFlow recommendation backend — my graduation project, covering mobile UI, API integration, and applied ML end-to-end.',
      ar: 'تطبيق خزانة ملابس متعدد المنصات بـ Flutter مع واجهة خلفية للتوصيات بـ Django وTensorFlow — مشروع تخرجي، ويغطي واجهات الهاتف وتكامل الواجهات البرمجية وتطبيق تعلم الآلة من البداية إلى النهاية.',
    },
    tags: ['Flutter', 'Django', 'TensorFlow', 'REST API', 'Mobile App'],
    githubUrl: 'https://github.com/Wa7ze/outfitly-3',
    cover: 'outfitly-app/1',
    gallery: ['outfitly-app/1', 'outfitly-app/2', 'outfitly-app/3'],
    overview: {
      en: 'Outfitly is my graduation project: an AI-powered wardrobe companion split cleanly between a Flutter cross-platform client and a Django + TensorFlow backend. The Flutter app handles the digital wardrobe, outfit planner, and social feed, communicating with the backend over a REST API; the backend uses TensorFlow models to analyze clothing items and generate personalized outfit recommendations. Building it meant working across the whole stack — mobile UI/UX in Flutter, API contract design, and integrating a trained ML model into a real product — which is what made it the strongest demonstration of my range as an engineer during my degree.',
      ar: 'Outfitly هو مشروع تخرجي: رفيق ذكي لخزانة الملابس مدعوم بالذكاء الاصطناعي، مقسم بوضوح بين تطبيق Flutter متعدد المنصات وواجهة خلفية بـ Django وTensorFlow. يتولى تطبيق Flutter الخزانة الرقمية ومخطط الإطلالات والموجز الاجتماعي، ويتواصل مع الواجهة الخلفية عبر واجهة REST؛ وتستخدم الواجهة الخلفية نماذج TensorFlow لتحليل قطع الملابس وتوليد توصيات إطلالات مخصصة. تطلّب بناؤه العمل عبر كامل المنظومة — واجهات وتجربة مستخدم الهاتف في Flutter، وتصميم عقود الواجهات البرمجية، ودمج نموذج تعلم آلة مدرّب في منتج حقيقي — وهو ما جعله أقوى دليل على نطاق مهاراتي كمهندس خلال دراستي.',
    },
  },
];

/** Legacy fake-but-stable "response time": 40 + (sum of slug char codes % 141). Ported as-is. */
export function responseTimeMs(slug: string): number {
  let sum = 0;
  for (const ch of slug) sum += ch.charCodeAt(0);
  return 40 + (sum % 141);
}

/** The JSON "response body" shown in an expanded card, in the legacy format (no repo: no "repo" line). */
export function projectJson(p: Project): string {
  const stack = p.tags.map((t) => `"${t}"`).join(', ');
  const repo = p.githubUrl ? `,\n  "repo": "${p.githubUrl}"` : '';
  return `{\n  "slug": "${p.slug}",\n  "stack": [${stack}]${repo}\n}`;
}
