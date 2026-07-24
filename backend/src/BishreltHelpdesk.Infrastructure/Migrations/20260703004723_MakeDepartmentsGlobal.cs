using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BishreltHelpdesk.Infrastructure.Migrations
{
    /// <summary>
    /// Хэлтсийг компаниас хамааралгүй, нийт компанид нийтлэг болгоно.
    /// Давхардсан нэртэй хэлтсүүдийг (компани тус бүрд үүссэн) нэгтгэж,
    /// хэрэглэгчдийн холбоосыг амьд үлдэх хэлтэс рүү шилжүүлнэ.
    /// </summary>
    public partial class MakeDepartmentsGlobal : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // 1) Давхардсан хэлтсүүдийн хэрэглэгчдийг амьд үлдэх хэлтэс рүү шилжүүлнэ.
            //    Бүлэглэлт: lower(btrim(Name)); амьд үлдэгч: хамгийн эрт үүссэн нь.
            //    users.DepartmentId FK нь ON DELETE SET NULL тул устгахаас ӨМНӨ заавал шилжүүлнэ.
            migrationBuilder.Sql("""
                WITH ranked AS (
                    SELECT "Id",
                           first_value("Id") OVER (
                               PARTITION BY lower(btrim("Name"))
                               ORDER BY "CreatedAt" ASC, "Id" ASC
                           ) AS survivor_id
                    FROM departments
                ),
                dups AS (
                    SELECT "Id", survivor_id FROM ranked WHERE "Id" <> survivor_id
                )
                UPDATE users u
                SET "DepartmentId" = d.survivor_id
                FROM dups d
                WHERE u."DepartmentId" = d."Id";
                """);

            // 2) Давхардсан хэлтсүүдийг устгана
            migrationBuilder.Sql("""
                WITH ranked AS (
                    SELECT "Id",
                           first_value("Id") OVER (
                               PARTITION BY lower(btrim("Name"))
                               ORDER BY "CreatedAt" ASC, "Id" ASC
                           ) AS survivor_id
                    FROM departments
                )
                DELETE FROM departments
                WHERE "Id" IN (SELECT "Id" FROM ranked WHERE "Id" <> survivor_id);
                """);

            // 3) Компани холбоосыг арилгана
            migrationBuilder.DropForeignKey(
                name: "FK_departments_companies_CompanyId",
                table: "departments");

            migrationBuilder.DropIndex(
                name: "IX_departments_CompanyId_Name",
                table: "departments");

            migrationBuilder.DropColumn(
                name: "CompanyId",
                table: "departments");

            // 4) Нэрсийн эхлэл/төгсгөлийн зайг цэвэрлэнэ
            //    (нэгтгэлт lower(btrim)-ээр хийгдсэн тул давхардал үүсэхгүй).
            //    Тайлан-шүүлтүүд таарч байхын тулд snapshot багануудыг мөн цэвэрлэнэ.
            migrationBuilder.Sql("""
                UPDATE departments SET "Name" = btrim("Name") WHERE "Name" <> btrim("Name");
                UPDATE computers SET "Department" = btrim("Department")
                    WHERE "Department" IS NOT NULL AND "Department" <> btrim("Department");
                UPDATE tickets SET "Department" = btrim("Department")
                    WHERE "Department" IS NOT NULL AND "Department" <> btrim("Department");
                """);

            // 5) Нэр глобал давхардахгүй
            migrationBuilder.CreateIndex(
                name: "IX_departments_Name",
                table: "departments",
                column: "Name",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Нэгтгэсэн давхардлуудыг сэргээх боломжгүй тул энэ миграци буцаагдахгүй
            throw new NotSupportedException(
                "MakeDepartmentsGlobal миграцийг буцаах боломжгүй: компани тус бүрийн давхардсан хэлтсүүд нэгтгэгдсэн.");
        }
    }
}
