using BishreltHelpdesk.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace BishreltHelpdesk.Infrastructure.Data.Configurations;

public class AcReadingLogConfiguration : IEntityTypeConfiguration<AcReadingLog>
{
    public void Configure(EntityTypeBuilder<AcReadingLog> builder)
    {
        builder.ToTable("ac_readings");
        builder.HasKey(r => r.Id);
        builder.Property(r => r.Id).UseIdentityByDefaultColumn();
        builder.Property(r => r.ReadAt).IsRequired();
        builder.Property(r => r.State).IsRequired().HasMaxLength(20);

        // Тайлан хугацааны мужаар шүүдэг
        builder.HasIndex(r => r.ReadAt);
    }
}
