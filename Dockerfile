# syntax=docker/dockerfile:1
#
# 杀略 · 三国杀OL研习台 —— 静态站点镜像
# 应用本身无需后端，构建时只打包浏览器运行所需文件，由 Nginx 提供 HTTP 服务。
FROM nginx:alpine

LABEL org.opencontainers.image.title="Shalue - Sanguosha OL Study Desk" \
      org.opencontainers.image.description="离线可用的三国杀OL研习台：牌堆图谱、武将档案、裴秀十六州路线与精细方位图、规则数值百科" \
      org.opencontainers.image.version="v5"

# 用自定义站点配置替换镜像默认站点
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf

# 仅复制静态站点必要的文件（.dockerignore 会排除文档截图、工具与源数据）
COPY index.html favicon.svg manifest.webmanifest sw.js /usr/share/nginx/html/
COPY css/ /usr/share/nginx/html/css/
COPY js/ /usr/share/nginx/html/js/
COPY assets/ /usr/share/nginx/html/assets/
COPY docs/ /usr/share/nginx/html/docs/

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1/healthz || exit 1
