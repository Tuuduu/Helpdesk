using BishreltHelpdesk.Application.DTOs.Departments;
using BishreltHelpdesk.Application.Interfaces;
using BishreltHelpdesk.Domain.Entities;
using BishreltHelpdesk.Domain.Exceptions;
using BishreltHelpdesk.Domain.Interfaces;
using BishreltHelpdesk.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace BishreltHelpdesk.Infrastructure.Services;

public class DepartmentService : IDepartmentService
{
    private readonly AppDbContext _context;
    private readonly IUnitOfWork _unitOfWork;

    public DepartmentService(
        AppDbContext context,
        IUnitOfWork unitOfWork)
    {
        _context = context;
        _unitOfWork = unitOfWork;
    }

    public async Task<List<DepartmentResponse>> GetListAsync()
    {
        // Хэлтэс нийт компанид нийтлэг тул бүгдийг буцаана
        return await _context.Departments
            .OrderBy(d => d.Name)
            .Select(d => new DepartmentResponse
            {
                Id = d.Id,
                Name = d.Name,
                UserCount = _context.Users.Count(u => u.DepartmentId == d.Id),
                CreatedAt = d.CreatedAt
            })
            .ToListAsync();
    }

    public async Task<DepartmentResponse> CreateAsync(CreateDepartmentRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
            throw new BadRequestException("Хэлтсийн нэр заавал бөглөнө");

        var name = request.Name.Trim();

        var exists = await _context.Departments
            .AnyAsync(d => d.Name.ToLower() == name.ToLower());
        if (exists)
            throw new BadRequestException($"'{name}' нэртэй хэлтэс аль хэдийн бүртгэгдсэн");

        var dept = new Department
        {
            Id = Guid.NewGuid(),
            Name = name
        };

        await _context.Departments.AddAsync(dept);
        await _unitOfWork.SaveChangesAsync();

        return new DepartmentResponse
        {
            Id = dept.Id,
            Name = dept.Name,
            UserCount = 0,
            CreatedAt = dept.CreatedAt
        };
    }

    public async Task<DepartmentResponse> UpdateAsync(Guid id, UpdateDepartmentRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
            throw new BadRequestException("Хэлтсийн нэр заавал бөглөнө");

        var dept = await _context.Departments.FindAsync(id)
            ?? throw new NotFoundException("Хэлтэс олдсонгүй");

        var name = request.Name.Trim();

        var exists = await _context.Departments
            .AnyAsync(d => d.Id != id && d.Name.ToLower() == name.ToLower());
        if (exists)
            throw new BadRequestException($"'{name}' нэртэй хэлтэс аль хэдийн бүртгэгдсэн");

        dept.Name = name;
        await _unitOfWork.SaveChangesAsync();

        return new DepartmentResponse
        {
            Id = dept.Id,
            Name = dept.Name,
            UserCount = await _context.Users.CountAsync(u => u.DepartmentId == dept.Id),
            CreatedAt = dept.CreatedAt
        };
    }

    public async Task DeleteAsync(Guid id)
    {
        var dept = await _context.Departments.FindAsync(id)
            ?? throw new NotFoundException("Хэлтэс олдсонгүй");

        // User-уудаас холбоосыг арилгана (SetNull)
        _context.Departments.Remove(dept);
        await _unitOfWork.SaveChangesAsync();
    }
}
