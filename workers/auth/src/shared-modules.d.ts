declare module "*/jingke-neice/js/data.js" {
  const data: {
    byId: Record<string, unknown>;
    order: string[];
  };
  export default data;
}

declare module "*/jingke-neice/js/grade.js" {
  const grade: {
    norm(value: string): string;
    grade(passage: unknown, text: string): { ok: boolean; reason: string; score?: number };
  };
  export default grade;
}

declare module "*/jingqing/js/data.js" {
  const data: {
    byId: Record<string, unknown>;
    order: string[];
  };
  export default data;
}

declare module "*/jing-qing/js/data.js" {
  const data: {
    byId: Record<string, unknown>;
    order: string[];
  };
  export default data;
}

declare module "*/jingqing/js/grade.js" {
  const grade: {
    norm(value: string): string;
    grade(passage: unknown, text: string): { ok: boolean; reason: string; score?: number };
  };
  export default grade;
}
