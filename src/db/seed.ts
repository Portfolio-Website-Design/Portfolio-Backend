import bcrypt from "bcryptjs";
import type { RowDataPacket } from "mysql2/promise";
import { env } from "../config/env.js";
import { pool } from "./pool.js";

async function seedAdmin() {
  const passwordHash = await bcrypt.hash(env.ADMIN_PASSWORD, 12);
  await pool.query(
    `INSERT INTO users (email, password_hash, full_name) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), full_name = VALUES(full_name)`,
    [env.ADMIN_EMAIL.toLowerCase(), passwordHash, env.ADMIN_FULL_NAME],
  );
  console.log(`Administrateur prêt : ${env.ADMIN_EMAIL}`);
}

async function seedIfEmpty(table: string, insert: () => Promise<void>) {
  const [rows] = await pool.query<RowDataPacket[]>(`SELECT COUNT(*) AS total FROM ${table}`);
  if (Number(rows[0]?.total) > 0) {
    console.log(`${table} : données existantes conservées`);
    return;
  }
  await insert();
  console.log(`${table} : données initiales insérées`);
}

const experiences = [
  ["Mahiratra Groupe", "Application intranet", "Développement d'une application intranet pour la gestion interne de l'entreprise.", "2025"],
  ["Mahiratra Groupe", "Transformation digitale", "Développement d'une application de transport maritime pour la gestion des bateaux d'une entreprise.", "2025"],
  ["Tranoweb", "Mdgformation", "Contribution au développement d'une plateforme de formation en ligne.", "2024"],
  ["Faculté des Sciences", "Gestion d'emploi du temps", "Développement d'un système universitaire de gestion d'emploi du temps.", "2023"],
  ["Fyhary Soft", "Gestion d'entrepôt", "Création d'une application de gestion de stock et d'entrepôt.", "2022"],
];

const skillCategories: Array<[string, string[]]> = [
  ["Frontend", ["React.js", "Vue.js", "Next.js", "JavaScript", "TypeScript", "HTML/CSS", "TailwindCSS", "SASS"]],
  ["Backend", ["Node.js", "PHP", "Django REST Framework", "Spring Boot"]],
  ["Base de données", ["MongoDB", "MySQL"]],
  ["Design", ["Figma"]],
  ["Méthodologies", ["2TUP", "Merise", "Agile / Scrum", "UML"]],
  ["Outils", ["Visual Paradigm", "VS Code", "Postman", "Git/GitHub/GitLab"]],
];

const projects: Array<[string, string, string[]]> = [
  [
    "Transport maritime",
    "Plateforme complète de gestion du transport maritime : réservation de cargaisons, suivi des navires et facturation.",
    ["React", "TypeScript", "Tailwind CSS", "Node.js", "Express", "MongoDB", "Redux Toolkit", "Figma"],
  ],
  [
    "AESN Fianarantsoa",
    "Site vitrine d'une association d'étudiants solidaires et natifs d'Antalaha, présentant ses activités.",
    ["React", "TypeScript", "Tailwind CSS"],
  ],
  [
    "Natura Vanilla",
    "Site vitrine d'une entreprise spécialisée dans la production et la vente de vanille naturelle à Madagascar.",
    ["HTML", "CSS", "JavaScript", "Tailwind CSS"],
  ],
];

const education = [
  ["Master professionnel et ingénieur en informatique", "École Nationale de l'Informatique (ENI), Madagascar", "Spécialisation en génie logiciel et bases de données", "2025"],
  ["Licence professionnelle en informatique", "École Nationale de l'Informatique (ENI), Madagascar", "Formation approfondie en développement logiciel", "2023"],
  ["Baccalauréat", "Lycée Horace François, Antalaha, Madagascar", "Obtention du diplôme du baccalauréat", "2019"],
];

async function main() {
  try {
    await seedAdmin();

    await seedIfEmpty("experiences", async () => {
      await pool.query("INSERT INTO experiences (company, role, description, period, sort_order) VALUES ?",
        [experiences.map(([company, role, description, period], index) => [company, role, description, period, index])]);
    });

    await seedIfEmpty("skills", async () => {
      const rows: Array<[string, string, number]> = [];
      let order = 0;
      for (const [category, items] of skillCategories) {
        for (const item of items) rows.push([item, category, order++]);
      }
      await pool.query("INSERT INTO skills (name, category, sort_order) VALUES ?", [rows]);
    });

    await seedIfEmpty("education", async () => {
      await pool.query("INSERT INTO education (degree, school, description, period, sort_order) VALUES ?",
        [education.map(([degree, school, description, period], index) => [degree, school, description, period, index])]);
    });

    await seedIfEmpty("projects", async () => {
      await pool.query(
        "INSERT INTO projects (title, description, objectives, stack, features, details, github_url, sort_order) VALUES ?",
        [projects.map(([title, description, stack], index) => [title, description, "", JSON.stringify(stack), "[]", "[]", null, index])],
      );
    });
  } finally {
    await pool.end();
  }
}

await main();
