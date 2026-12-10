import { defineMiddlewares } from "@medusajs/framework/http"

export default defineMiddlewares({
  routes: [
    {
      matcher: "/admin/apeks-uploads",
      bodyParser: false,
    },
    {
      matcher: "/admin/apeks-catalog/import",
      bodyParser: { sizeLimit: "20mb" },
    },
    {
      matcher: "/admin/apeks-products*",
      bodyParser: { sizeLimit: "10mb" },
    },
  ],
})
