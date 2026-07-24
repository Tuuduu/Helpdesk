using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BishreltHelpdesk.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddUserPermissionFlags : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "CanAddComputers",
                table: "users",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "CanViewReports",
                table: "users",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "CanViewVendors",
                table: "users",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            // Одоо байгаа Admin-ууд өнөөдрийн эрхээ хадгална:
            // компьютер нэмэх, тайлан, харилцагч лавлах бүгд нээлттэй хэвээр.
            // SuperAdmin флаг шаардахгүй; Accountant/HRManager анхнаасаа хаалттай эхэлнэ.
            migrationBuilder.Sql(
                """
                UPDATE users
                SET "CanAddComputers" = TRUE,
                    "CanViewReports" = TRUE,
                    "CanViewVendors" = TRUE
                WHERE "Role" = 'Admin';
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "CanAddComputers",
                table: "users");

            migrationBuilder.DropColumn(
                name: "CanViewReports",
                table: "users");

            migrationBuilder.DropColumn(
                name: "CanViewVendors",
                table: "users");
        }
    }
}
