import { z } from "zod";
import type { ResourceConfig } from "./resources.js";

const sortOrder = z.coerce.number().int().min(0).max(9999).default(0);

export const experiencesResource: ResourceConfig = {
  table: "experiences",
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

export const educationResource: ResourceConfig = {
  table: "education",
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
