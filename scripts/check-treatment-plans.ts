import { prisma } from '../src/lib/db';

async function main() {
  const rows = await prisma.treatmentPlan.findMany({ orderBy: { id: 'asc' } });
  console.log('COUNT', rows.length);
  const extraction = rows.filter((r) => r.category === 'Extraction').length;
  const prosthesis = rows.filter((r) => r.category === 'Prosthesis Removal').length;
  console.log('Extraction', extraction);
  console.log('Prosthesis Removal', prosthesis);
  console.log('SAMPLE', rows.slice(0, 10));
}

main().finally(() => prisma.$disconnect());
