import { defineMiddlewares } from "@medusajs/framework/http"

export default defineMiddlewares({
  routes: [
    {
      matcher: "/admin/apeks-uploads",
      bodyParser: false,
    },
  ],
})
