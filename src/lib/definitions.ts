import { z } from "zod";
import type { ResourceConfig } from "./resources.js";

const sortOrder = z.coerce.number().int().min(0).max(9999).default(0);

export const experiencesResource: ResourceConfig = {
  table: "experiences",
  updatedAtColumn: "updated_at",
  columns: {
    company: "company",
    role: "role",
    description: "description",
    period: "period",
    sortOrder: "sort_order",
  },
  schema: z.object({
    company: z.string().trim().min(1).max(150),
    role: z.string().trim().min(1).max(150),
    description: z.string().trim().min(1).max(2000),
    period: z.string().trim().min(1).max(50),
    sortOrder,
  }),
};

export const skillsResource: ResourceConfig = {
  table: "skills",
  updatedAtColumn: "updated_at",
  columns: {
    name: "name",
    category: "category",
    sortOrder: "sort_order",
  },
  schema: z.object({
    name: z.string().trim().min(1).max(100),
    category: z.string().trim().min(1).max(100),
    sortOrder,
  }),
};

const jsonList = (maxItems: number, maxLength: number) =>
  z.array(z.string().trim().min(1).max(maxLength)).max(maxItems).transform((items) => JSON.stringify(items));

export const projectsResource: ResourceConfig = {
  table: "projects",
  columns: {
    title: "title",
    description: "description",
    objectives: "objectives",
    stack: "stack",
    features: "features",
    details: "details",
    githubUrl: "github_url",
    liveUrl: "live_url",
    sortOrder: "sort_order",
  },
  readOnlyColumns: {
    imageUrl: "image_url",
  },
  schema: z.object({
    title: z.string().trim().min(1).max(150),
    description: z.string().trim().min(1).max(5000),
    objectives: z.string().trim().max(3000),
    stack: jsonList(30, 50),
    features: jsonList(30, 300),
    details: z
      .array(z.object({ label: z.string().trim().min(1).max(100), value: z.string().trim().min(1).max(500) }))
      .max(20)
      .transform((items) => JSON.stringify(items)),
    githubUrl: z
      .string()
      .trim()
      .max(255)
      .refine((url) => url === "" || /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+(\/\S*)?$/i.test(url), "Le lien doit pointer vers un dépôt GitHub")
      .transform((url) => url || null),
    liveUrl: z
      .string()
      .trim()
      .max(2048)
      .optional()
      .default("")
      .refine((url) => {
        if (!url) return true;
        try {
          const parsed = new URL(url);
          return parsed.protocol === "http:" || parsed.protocol === "https:";
        } catch {
          return false;
        }
      }, "Le lien du projet doit être une URL HTTP ou HTTPS")
      .transform((url) => url || null),
    sortOrder,
  }),
};

export const educationResource: ResourceConfig = {
  table: "education",
  updatedAtColumn: "updated_at",
  columns: {
    degree: "degree",
    school: "school",
    description: "description",
    period: "period",
    sortOrder: "sort_order",
  },
  schema: z.object({
    degree: z.string().trim().min(1).max(200),
    school: z.string().trim().min(1).max(200),
    description: z.string().trim().min(1).max(2000),
    period: z.string().trim().min(1).max(50),
    sortOrder,
  }),
};
