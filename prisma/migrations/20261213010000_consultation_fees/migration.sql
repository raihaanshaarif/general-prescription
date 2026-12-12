-- AlterTable
ALTER TABLE "users" ADD COLUMN     "consultation_fee" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN     "follow_up_fee" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN     "report_fee" DECIMAL(10,2) NOT NULL DEFAULT 0;

