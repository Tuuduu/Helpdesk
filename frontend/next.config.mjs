/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",

  // Dev горимд компайлдсан route-уудыг санах ойд удаан барина.
  // Анхдагчаар (~25 сек) идэвхгүй байсан хуудас хөөгддөг тул sidebar-аар
  // буцаж ороход дахин компайл болж удаашрдаг байсан.
  // Анхдагч нь maxInactiveAge 60 сек / pagesBufferLength 5 — 9+ хуудастай
  // энэ апп-д хуудас байнга хөөгдөж дахин компайл болдог байсан.
  onDemandEntries: {
    maxInactiveAge: 60 * 60 * 1000, // 1 цаг
    pagesBufferLength: 25, // бүх үндсэн хуудсыг зэрэг санах ойд барих
  },
};

export default nextConfig;
