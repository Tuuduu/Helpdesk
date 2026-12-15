using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace BishreltHelpdesk.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddNotificationSettingsAndAcReadings : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "UnansweredNotifiedAt",
                table: "tickets",
                type: "timestamp with time zone",
                nullable: true);

            // "Хариу өгөөгүй тикетийн сануулга" онцлог шинээр нэмэгдэж байгаа тул
            // одоо "Шинэ" төлөвтэй байгаа хуучин тикетүүдийг "шалгасан" гэж тэмдэглэнэ —
            // суулгасны дараа тэдгээрээр сануулга явахгүй, зөвхөн шинээр ирэх тикетэд үйлчилнэ.
            migrationBuilder.Sql(
                "UPDATE tickets SET \"UnansweredNotifiedAt\" = now() WHERE \"Status\" = 'New';");

            migrationBuilder.AlterColumn<string>(
                name: "Value",
                table: "app_configs",
                type: "character varying(4000)",
                maxLength: 4000,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "character varying(500)",
                oldMaxLength: 500);

            migrationBuilder.CreateTable(
                name: "ac_readings",
                columns: table => new
                {
                    Id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    ReadAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    TemperatureC = table.Column<double>(type: "double precision", nullable: true),
                    HumidityPercent = table.Column<double>(type: "double precision", nullable: true),
                    State = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ac_readings", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ac_readings_ReadAt",
                table: "ac_readings",
                column: "ReadAt");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ac_readings");

            migrationBuilder.DropColumn(
                name: "UnansweredNotifiedAt",
                table: "tickets");

            migrationBuilder.AlterColumn<string>(
                name: "Value",
                table: "app_configs",
                type: "character varying(500)",
                maxLength: 500,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "character varying(4000)",
                oldMaxLength: 4000);
        }
    }
}
