# 📑 프로젝트

- apps/addcon

# ⚙️ 기본 운영환경

1. yarn@4.9.2
2. turborepo (^2.5.4)
3. next.js (^15.3.0)
4. Docker(Docker Compose) - build

# 🔖 Command Line Interface

```bash
// Install all the dependencies
yarn install

// 각 개발서버 실행
yarn dev:addcon // 개발
yarn stage:addcon // QA
yarn prod:addcon // 운영

// 빌드 명령어 (도커 이미지 및 컨테이너 생성)
yarn up:addcon:dev // 개발
yarn up:addcon:stage // QA
yarn up:addcon:prod // 운영

// 도커 이미지 및 컨테이너 제거 (-)
yarn down:addcon:dev // 개발
yarn down:addcon:stage // QA
yarn down:addcon:prod // 운영
```

# 🪟 Browser Compatibility:

- Chrome: 98 (2022-02-01)
- FireFox: 94 (2021-11-02)
- Safari(MacOS, iOS): 15.4 (2021-11-02)
- Recommended Resolution
  - 1080p (FHD) 이상

# 🗂️ 폴더 용도

- app(Server) -> 페이지 라우팅 및 기본 SSR, ISR 처리 (메타, 쿼리스트링, 경로 파라메터 등등...)
- processes(Server) - 서버측 초기 데이터 및 권한 처리 및 Widgets의 집합
- widgets(Server/Client) -> 각 Features, Entities, Shared 조합의 레이아웃
- features(Client) -> 각 도메인별 UI, 모델 및 설정
- entities(Client) -> 각 도메인 레벨에서 공유되는 공통 모델 및 설정
- shared(Client) -> 모든 레벨에서 공유되는 아토믹(일부 기능) UI, 모델 및 설정

## 🗂️ 세부 폴더 구조

- api -> Fetch 모음
- model -> 데이터 핸들러
- ui -> 화면 구성

# 🧩 컴포넌트 흐름

- App -> Processes -> Widgets -> Features -> Entities -> Shared

# 🔖 도메인 및 라우팅, 참고사항

- 주요 참고사항

## 1. 공통

- Next.js기반 프로젝트
- 스타일은 [TailwindCSS](https://tailwindcss.com/)를 기반으로 사용 중
- 전체적인 큰 부분의 UI는 완료되어 있는 상태
  (내부 자잘한 모달 또는 일부 페이지 누락 및 수정이 필요할 수 있음)
- Docker(Docker Compose)를 기반으로 빌드구성

      - Docker Installer, Runner 분리 적용
      - Installer: node:22-alpine(Alpine-musl) -> node:22-bullseye(Debian-glibc)
      - Runner: node:22-alpine(Alpine-musl) 유지
      - Konva의 내부 의존성 관련 문제로 업스트림 레벨에서의 근본적인 문제이며, 이는 컴파일 및 실행 환경에 필요한 여러 필수 바이너리(C, C++)를 요구함 (Apline-musl환경에서는 정상적인 컴파일 불가능)

  ```docker
  FROM node:22-bullseye AS base

  FROM base AS builder
  RUN apt-get update && apt-get install -y \
  git \
  curl

  # 작업 디렉토리 설정
  WORKDIR /app
  RUN yarn global add turbo
  COPY . .
  RUN turbo prune addcon --docker

  # 설치 스테이지
  FROM base AS installer

  # ✅ native 빌드를 위한 라이브러리 설치 (canvas, sharp 등 포함)
  RUN apt-get update && apt-get install -y \
  build-essential \
  python3 \
  libcairo2-dev \
  libpango1.0-dev \
  libjpeg-dev \
  libgif-dev \
  librsvg2-dev \
  pkg-config

  WORKDIR /app

  # .yarnrc.yml 명시적 생성
  RUN echo "nodeLinker: node-modules" > .yarnrc.yml

  COPY .gitignore .gitignore
  COPY --from=builder /app/out/json/ .
  COPY --from=builder /app/out/yarn.lock ./yarn.lock

  RUN corepack enable && corepack prepare yarn@stable --activate
  RUN yarn install
  ENV NEXT_SHARP_PATH=/app/node_modules/sharp

  # 빌드
  COPY --from=builder /app/out/full/ .
  RUN yarn turbo run build:addcon:dev --filter=addcon...

  # FROM base AS runner
  FROM node:22-alpine AS runner


  WORKDIR /app

  # 권한 제한된 사용자 추가
  RUN addgroup --system --gid 1001 nodejs
  RUN adduser --system --uid 1001 nextjs
  USER nextjs

  COPY --from=installer /app/apps/addcon/next.config.ts .
  COPY --from=installer /app/apps/addcon/package.json .

  COPY --from=installer --chown=nextjs:nodejs /app/apps/addcon/.next/standalone ./
  COPY --from=installer --chown=nextjs:nodejs /app/apps/addcon/.next/static ./apps/addcon/.next/static
  COPY --from=installer --chown=nextjs:nodejs /app/apps/addcon/public ./apps/addcon/public

  CMD node apps/addcon/server.js

  EXPOSE 3000
  ```

  ```yml
  services:
  addcon-dev:
    build:
      context: ../../
      dockerfile: apps/addcon/Dockerfile.dev
    platform: linux/amd64
    image: addcon-image-dev:latest
    container_name: addcon-container-dev
    ports:
      - "3003:3000"
    environment:
      - NODE_ENV=development
    restart: always
  ```

- 미들웨어에서 로그인 여부 및 라우팅 기본 제어 설정되어 있음

  ```ts
  import { NextResponse, NextRequest } from "next/server";
  import { isBlock, isBypass, routes } from "./shared/config";

  export async function middleware(req: NextRequest) {
    switch (req.url.includes("/api")) {
      case true: {
        return NextResponse.next();
      }
      default: {
        const name = process.env.SECRET_TOKEN_NAME || "BD658585576A7";

        const cookieHeader = req.headers.get("cookie") || "";

        const token = cookieHeader
          .split("; ")
          .find((cookie) => cookie.startsWith(`${name}=`))
          ?.split("=")[1];

        //* 로그인 여부 확인 및 리다이렉트
        if (!token && !isBypass(req.nextUrl.pathname)) {
          return NextResponse.redirect(new URL(routes.pages.signIn(), req.url));
        }
        //* 로그인 시 특정 페이지 이동 막기
        if (!!token && isBlock(req.nextUrl.pathname)) {
          return NextResponse.redirect(
            new URL(routes.pages.dashboard(), req.url)
          );
        }
        return NextResponse.next();
      }
    }
  }

  export const config = {
    matcher: ["/((?!_next/static|_next/image|.*\\.ico|.*\\.svg|api/).*)"],
  };
  ```

- API 요청 및 에러에 대한 핸들링은 구성되어 있음(미처 인지하지 못했거나 일부 예외 처리는 필요함)
- API는 내부 API/ 외부 API(client/server) 형태로 구분하고 있으며 용도에 따라 사용 중
- fetch 함수를 호출하는 래퍼는 fp-ts를 기반으로 구성

  ```ts
  import { tryCatch, TaskEither } from "fp-ts/TaskEither";
  import { Either } from "fp-ts/Either";
  import { Decoder } from "io-ts";
  import { PathReporter } from "io-ts/PathReporter";
  import {
    FetchError,
    responseErrorCodeHandler,
    ValidationError,
  } from "./error-handler";

  export const serverFetch = async (url: string, options: RequestInit = {}) => {
    const baseURL = process.env.SECRET_API_URL || "";
    return await fetch(`${baseURL}${url}`, options);
  };

  export const clientFetch = async (url: string, options: RequestInit = {}) => {
    const baseURL = "";
    return await fetch(`${baseURL}${url}`, options);
  };

  export const onLoader = (
    t: "on" | "off",
    selector: string | undefined = "#add-loader"
  ) => {
    const loader = document?.querySelector(selector);

    if (!loader) return;
    if (t === "on") {
      loader.classList.remove("hidden");
      loader.classList.add("flex");
    } else {
      loader.classList.remove("flex");
      loader.classList.add("hidden");
    }
  };

  // 범용 함수
  export async function fetchAndDecode<T extends Response, A = unknown>(
    request: () => Promise<T>,
    decoder?: Decoder<unknown, A>,
    onError: (e: unknown) => FetchError = (e) => {
      //* 에러 핸들러
      const error = e instanceof Error ? e : new Error("Unknown error");
      return error as FetchError;
    }
  ): Promise<Either<FetchError, A>> {
    const task: TaskEither<FetchError, A> = tryCatch(async () => {
      const raw = await request();

      const data = await responseErrorCodeHandler(raw);

      if (!decoder) {
        // 디코더 없으면 디코딩 생략
        return data as A;
      }

      const decoded = decoder.decode(data.dataObj);
      if (decoded._tag === "Left") {
        const message = PathReporter.report(decoded).join("\n");
        throw new ValidationError(`Validation Error:\n${message}`);
      }

      return decoded.right;
    }, onError);

    return task();
  }

  // 범용 리다이렉트 함수
  export async function fetchAndRedirect<T extends Response, A = unknown>(
    request: () => Promise<T>,
    decoder?: Decoder<unknown, A>,
    onError: (e: unknown) => FetchError = (e) => {
      //* 에러 핸들러
      const error = e instanceof Error ? e : new Error("Unknown error");
      return error as FetchError;
    }
  ): Promise<Either<FetchError, A | undefined>> {
    const task: TaskEither<FetchError, A | undefined> = tryCatch(async () => {
      const raw = await request();

      // 204 No Content, 30x Redirect 등 바디 없는 상태 처리
      if (raw.status === 204 || (raw.status >= 300 && raw.status < 400)) {
        return undefined;
      }

      await responseErrorCodeHandler(raw);
    }, onError);

    return task();
  }
  ```

  ```ts
  import { NextResponse } from "next/server";
  import * as E from "fp-ts/lib/Either";
  import { redirect } from "next/navigation";
  import { createQueryString } from "../utils";
  import { routes } from "../config";

  export class FetchError extends Error {
    status: number;
    responseBody: unknown;

    constructor(
      status: number,
      name: string,
      message: string,
      responseBody: unknown
    ) {
      super(message);
      this.name = name;
      this.status = status;
      this.responseBody = responseBody;

      // 캡처 스택 유지 (환경에 따라 필요)
      if (Error.captureStackTrace) {
        Error.captureStackTrace(this, FetchError);
      }
    }
  }

  export class ValidationError extends Error {
    statusCode: number;
    constructor(message: string, statusCode = 400) {
      super(message);
      this.name = "ValidationError";
      this.statusCode = statusCode;
    }
  }

  //* 요청 에러 생성 함수(상태코드 기반)
  export async function responseErrorHandler(res: Response) {
    const body = await res.json();

    if (!res.ok || res.status >= 400) {
      const msg = Object.prototype.hasOwnProperty.call(body, "msg")
        ? body.msg
        : body.detail || "알 수 없는 문제가 발생하였습니다.";
      const name = Object.prototype.hasOwnProperty.call(body, "code")
        ? body.code
        : body.title || "An unknown problem has occurred.";
      throw createdFetchError(res.status, name, msg, body);
    }
    return body;
  }

  //* 요청 에러 생성함수(내부 코드 기반)
  export async function responseErrorCodeHandler(res: Response) {
    if (!res.ok || res.status >= 400) {
      throw createdFetchError(
        res.status,
        "An unknown problem has occurred.",
        "알 수 없는 문제가 발생하였습니다.",
        {}
      );
    }

    if (res.status === 200) {
      const body = await res.json();
      if (body.code !== "R000") {
        throw createdFetchError(
          getErrorStatusCode(body.code),
          body.code,
          body.msg,
          {}
        );
      }
      return body;
    }
    return;
  }

  //* 서버측 에러 핸들러
  export function serverErrorHandler(error: FetchError) {
    const stack = JSON.stringify({
      status: error.status || 500,
      resultCode: "0000",
      resultMsg: error.message,
      responseDateTime: `${new Date()}`,
    });

    let data: Record<string, string>;

    try {
      const body = error.responseBody as string;

      data = JSON.parse(body || stack);
      return NextResponse.json(data, {
        status: Number(error.status),
      });
    } catch (e) {
      // console.error("Error parsing stack:", e);
      console.log(error.message);
      data = JSON.parse(stack);
      return NextResponse.json(data, {
        status: Number(error.status || 500),
      });
    }
  }

  export type ErrorParams = {
    status: number;
    description: string;
    name: string;
    stack: string;
  };

  //* TaskEither에서 데이터 반환 혹은 에러처리 함수
  export function resolveOrRedirect<T>(
    res: E.Either<FetchError, T>,
    msg: string = "resolveOrRedirect"
  ): T {
    if (res._tag === "Left") {
      console.error(`${msg}:`, res.left);
      const status = Number(res.left.status);
      const obj: { [k in string]: string | number } = {};
      obj.status = status;
      obj.body = res.left.message;

      const qr = createQueryString(obj);
      redirect(`${routes.pages.error()}${qr}`);
    }

    return res.right;
  }

  //* 공통 FETCH 에러 생성 함수 (TaskEither에서 사용)
  export function createdFetchError(
    status: number,
    name: string,
    msg: string,
    body: unknown
  ): FetchError {
    return new FetchError(status, name, msg, body);
  }

  //* 에러코드 -> 상태코드 변환 (R000 이외에는 에러 처리 필요)
  function getErrorStatusCode(code: string) {
    switch (code) {
      case "R002": {
        return 401;
      }
      case "R005": {
        return 403;
      }
      case "R007": {
        return 403;
      }
      default: {
        return 400;
      }
    }
  }
  ```

- 환경변수는 실제 개발 환경 구성에 따른 추가 설정이나 변경이 필요하며, 운영이나 QA 서버 운영시 별도 설정 필요함 (구조적으론 분리되어 있으나 설정이 모두 같은 값이거나 임시로 넣은 데이터)

  ```ts
  import { NextConfig } from "next";
  import { getEnv, getRemotePatterns } from "@/shared/config";

  const nextConfig = (
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _phase: string,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _defaultConfig: Record<string, unknown>
  ): NextConfig => {
    const APP_ENV = process.env.APP_ENV || "development";

    return {
      output: "standalone",
      reactStrictMode: true,
      eslint: {
        ignoreDuringBuilds: false,
      },
      env: getEnv(APP_ENV),
      images: {
        remotePatterns: getRemotePatterns(APP_ENV),
      },
    };
  };

  export default nextConfig;
  ```

  ```ts
  import { RemotePattern } from "next/dist/shared/lib/image-config";

  export const getEnv = (t: string) => {
    const env = {
      SECRET_API_URL: "http://3.39.145.23/api/v1",
      SECRET_TOKEN_NAME: "BD658585576A7",
      SECRET_TOKEN_SECRET: "MPRZiqSPd0tvLFqOH7iEhkwA3VvY6vlT",
    };

    switch (t) {
      case "production": {
        env.SECRET_API_URL = "http://3.39.145.23/api/v1";
        env.SECRET_TOKEN_NAME = "B3636DCF41C84";
        env.SECRET_TOKEN_SECRET = "q2BeFuomAjtqBG52iSuUH6jjVO6oIHEp";
        break;
      }
      case "stage": {
        env.SECRET_API_URL = "http://3.39.145.23/api/v1";
        env.SECRET_TOKEN_NAME = "6DBEBDB1781D7";
        env.SECRET_TOKEN_SECRET = "LLk2e25eg29L9IcdtPUfTCajo3qxLMdy";
        break;
      }
      default: {
        env.SECRET_API_URL = "http://3.39.145.23/api/v1";
        env.SECRET_TOKEN_NAME = "BD658585576A7";
        env.SECRET_TOKEN_SECRET = "hJyRd5eoaXaKZr82gIgH8uvKfTeLmaq9";
      }
    }

    return env;
  };

  export const getRemotePatterns = (t: string): RemotePattern[] => {
    switch (t) {
      case "production":
        return [
          {
            protocol: "https",
            hostname: "s3.ap-northeast-2.amazonaws.com",
          },
        ];
      case "stage":
        return [
          {
            protocol: "https",
            hostname: "s3.ap-northeast-2.amazonaws.com",
          },
        ];
      default:
        return [
          {
            protocol: "https",
            hostname: "s3.ap-northeast-2.amazonaws.com",
          },
        ];
    }
  };
  ```

- [shadcn.ui](https://ui.shadcn.com/) 기반으로 공용 컴포넌트 작성(일부 이외의 커스텀 컴포넌트도 존재함)
- 아이콘은 [Lucide](https://lucide.dev/)을 사용 중
- 기본 로그인 기능은 개발 되어 있으나 RefreshToken에 대한 처리가 아직 안되어있음(server/client 모두 처리 필요)
- iron-session을 이용하여 사용자 인증을 처리함(서버측에서 모두 처리) SSL 환경을 상정하고 구현되어 배포시 사용하지 않는다면 별도의 수정이 필요할 수도 있음
- 메뉴에 대한 권한 처리는 추후에 적용 필요(시스템설정의 정의에 따라서 변경필요)
- 전체 공통 셀렉트 박스 내부 내용들을 임시 방편으로 상수 처리되어 있음 (백엔드에서 사용하는 데이터나 API를 통하여 재구성하고 임시 상수 데이터 제거 필요)
- Three.js 구성 컴포넌트들을 제거해도 상관없음
- 모든 외부 데이터는 io-ts를 이용하여 데이터 유효성 검증
- 내부 데이터는 zod, react-hook-form을 이용하여 유효성 검증
- 드래그앤드랍은 @dnd-kit 기반으로 구성되어 있음(일부 별개의 이벤트도 존재함)
- 내부 데이터 테이블은 기본적으로 완성된 라이브러리를 사용하지 않음(커스텀) 내부 기능을 구현 및 UI를 위한 라이브러리만 일부 의존하고 있음
- 컨펌 모달, 토스트는 컨텍스트 프로바이더 형태로 완전 전역형태가 아닌 도메인 단위 로컬형태로 사용 중

## 2. 대시보드 [ /dashboard ]

- UI 설계 완료후 진행 예정

## 3. 공간관리 [ /space-management ]

1.  장치관리 [ /device, /space ]

         - 운영시간 수정 누락된 부분 변경 필요함
         (주중, 주말, 공휴일 -> 요일별)
         - 원격 기능 중 원격뷰 기능 구현시 실시간 스트림 형태가 된다면 requestAnimationframe 구성 또는 아니라면 이미지 교체만으로 구현에 문제 없을 것으로 생각
         (현재 화면 좌표 비율과 마우스 이벤트만 처리하고 있음)
         - API 연동 필요함

2.  공간정보설정 [ /setting ]

         - 운영시간 수정 누락된 부분 변경 필요함
         (주중, 주말, 공휴일 -> 요일별)
         - 원격 기능 requestAnimationFrame 구성 필요
         (현재 좌표 비율만 처리하고 있음)
         - API 연동 필요함

3.  유지보수관리 [ /maintenance ]

         - 차트는 기본적으로 [AMChart5](https://www.amcharts.com/)를 사용 중
         - 다른 차트로 교체해도 무방함 (무겁지만 기본적으로 제공되는 기능이 많아서 [AMChart5](https://www.amcharts.com/) 사용 중입니다)
         - API 연동 필요함

4.  일정관리 [ /schedule ]

         - 달력은 [react-big-calendar](https://jquense.github.io/react-big-calendar/)를 사용 중입니다
         - 더 유용한 달력 라이브러리를 사용하고자 한다면 교체해도 됩니다
         - API 연동 필요함

## 4. 송출관리 [ /broadcast-management ]

1.  콘텐츠관리 [ /contents ]

         - 파일브라우저는 [chonky](https://chonky.io/)를 사용 중
         - 폴더생성, 파일업로드 기능은 구현되어 있음(내부 메타 데이터 미리보기 등..)
         - 컴포넌트 업로드의 경우 실제 컴포넌트 파일 구성을 확인 후 처리가 필요함(미구현)
         - API 연동 필요함

2.  자동편성 [ /auto-main, /auto-sub ]

         - UI 구성에 많은 변경사항이 존재할 수 있음
         (현재 기본적인 UI는 존재하나 누락된 부분이나 일정으로 인한 변경 사항에 적용이 필요)
         - 구조적으로 복잡한 관계로 재차 확인 필요
         - API 연동 필요함

3.  수동편성 [ /manual ]

         - 기본적인 UI 구성이 되어 있음
         - 자동편성과 마찮가지로 변경이 존재할 가능성 높음 재차 확인 필요
         - API 연동 필요함

## 5. 레이아웃관리 [ /layout-management ]

1.  레이아웃 [ /layouts ]

         - 레이아웃 편집기가 존재함(canvas 기반)
         [konva](https://konvajs.org/docs/react/index.html)를 기반으로 UI 이벤트 및 렌더링 기능 구현하였으며 편집기 자체에 UI상 옵션 외에 기능 정의가 존재하지 않기에
         별도로 정리가 필요함
         (옵션 외에 스냅 마그네틱, 정렬 라인, 캔버스 외각 이동 제한, 읽기전용, 동영상 및 이미지 적용 기능 등이 존재함)
         옵션 변경시 적용을 이벤트 종료 시점으로 통일되어 있음 만약 실시간 처리를 원하면 구조적 수정이 필요함 (현재 구조상 실시간으로 처리하면 불필요한 렌더로 성능 이슈가 존재함)
         컬러셋은 하단에 별도 작성되어 있음

    ```ts
    import Konva from "konva";
    import { KonvaEventObject, Node, NodeConfig } from "konva/lib/Node";
    import { Vector2d } from "konva/lib/types";
    import { RefObject, useEffect, useRef, useState } from "react";
    import { z } from "zod";

    //* 기본 뷰 타입
    export const ViewTypeEnum = z.enum([
      "VIEW",
      "COMPONENT",
      "OVERLAY",
      "WIDGET",
      "WIDGET_TEXT",
    ]);

    //* 서브 뷰 타입
    export const ViewSubTypeEnum = z.enum(["MAIN", "SUB", "OVERLAY"]);

    export type ViewType = z.infer<typeof ViewTypeEnum>;
    export type ViewSubType = z.infer<typeof ViewSubTypeEnum>;

    //* 공통 스키마
    const CommonSchema = z.object({
      x: z.number(),
      y: z.number(),
      width: z.number(),
      height: z.number(),
      color: z.object({
        r: z.number(),
        g: z.number(),
        b: z.number(),
        a: z.number(),
      }),
      strokeWidth: z.number().optional(),
      seq: z.number(),
      ratio: z.boolean(),
    });

    //* 컨텐츠 스키마
    const ContentSchema = z
      .object({
        url: z.string(),
        type: z.string(),
        name: z.string(),
        size: z.string(),
        file: z.any(),
        control: z.object({
          isPlay: z.boolean(),
          element: z.any(),
          ref: z.any(),
        }),
      })
      .optional();

    //* 위젯 스키마
    const WidgetSchema = z.object({
      l: z.number(),
      r: z.number(),
      t: z.number(),
      b: z.number(),
      align: z.string(),
      style: z.string(),
    });

    //* 위젯 텍스트 스키마
    const WidgetTextSchema = z.object({
      text: z.string(),
      color: z.object({
        r: z.number(),
        g: z.number(),
        b: z.number(),
        a: z.number(),
      }),
      style: z.string(),
      letterSpacing: z.string(),
    });

    //* 기본 스키마
    const EditorItemSchema = z.object({
      id: z.string(),
      name: z.string(),
      viewType: ViewTypeEnum,
      viewSubType: ViewSubTypeEnum,
      viewGroup: z.string(),
      common: CommonSchema,
      content: ContentSchema,
      widget: WidgetSchema,
      widgetText: WidgetTextSchema,
    });

    //* 풀 스키마
    export const DisplayEditorSchema = z.intersection(
      EditorItemSchema,
      z.object({
        components: z.array(EditorItemSchema).optional(),
      })
    );

    //* 기본 데이터 구조
    export type DisplayEditorData = z.infer<typeof DisplayEditorSchema>;

    //* 외부 이벤트 핸들링
    type EventHandler = {
      handleResize?: () => void;
      handleClick?: () => void;
      handleDoubleClick?: () => void;
      handleOnSelect?: (d?: DisplayEditorData) => void;
      handleOnTransform?: (d: DisplayEditorData) => void;
      handleOnDragMove?: (d: DisplayEditorData) => void;
    };

    //* 기본 매개값
    type Props = {
      items?: DisplayEditorData[];
      rootClass?: string;
      width?: number;
      height?: number;
      eventHandler?: EventHandler;
    };

    export function useKonvaHandler({
      rootClass = "remote-rect",
      items = [],
      width = 1920,
      height = 1080,
      eventHandler,
    }: Props = {}) {
      //* data
      const [data, setData] = useState<DisplayEditorData[]>(items);
      //* selected
      const [selected, setSelected] = useState<DisplayEditorData>();
      //* align
      const [alignmentLines, setAlignmentLines] = useState<
        Array<{ points: number[] }>
      >([]);

      //* 도형 조절 박스
      const [transform, setTransfrom] = useState<boolean>(false);

      //* 가상 디스플레이 (원본 사이즈)
      const [virtualSize, setVirtualSize] = useState({
        width,
        height,
      });

      //* 디스플레이 크기 (실제 그려지는 사이즈)
      const [displaySize, setDisplaySize] = useState({ width: 0, height: 0 });

      //* 마우스 좌표 상태
      const [pointerDisplay, setPointerDisplay] = useState({ x: 0, y: 0 });
      const [pointerVirtual, setPointerVirtual] = useState({ x: 0, y: 0 });

      //* Root Element
      const containerRef = useRef<HTMLElement>(null);
      //* 크기조절을 위한 참조
      const transformerRef = useRef<Konva.Transformer>(null);
      const selectedShapeRef = useRef<Konva.Group>(null);

      //* 더블 클릭 타임체크
      const clickTimeout = useRef<NodeJS.Timeout | null>(null);
      const hasDoubleClicked = useRef<boolean>(false);

      const scaleX = displaySize.width / virtualSize.width;
      const scaleY = displaySize.height / virtualSize.height;

      //* 마우스 이동 시 좌표 표기 이벤트
      const handleMouseMove = (e: any) => {
        const stage = e.target.getStage();
        const pos = stage.getPointerPosition();
        if (!pos) return;

        const { x, y } = pos;
        setPointerDisplay({ x: Math.round(x), y: Math.round(y) });
        setPointerVirtual({
          x: Math.round(x / scaleX),
          y: Math.round(y / scaleY),
        });
      };

      //* 리사이즈 이벤트
      const handleResize = () => {
        if (!containerRef.current) return;

        const containerWidth = containerRef.current.clientWidth;
        const containerHeight = containerRef.current.clientHeight;

        const virtualAspect = virtualSize.width / virtualSize.height;
        const containerAspect = containerWidth / containerHeight;

        let width = 0;
        let height = 0;

        if (virtualAspect > containerAspect) {
          // 가상 가로 비율이 더 큼 → 가로 기준
          width = containerWidth;
          height = width / virtualAspect;
        } else {
          // 세로 기준
          height = containerHeight;
          width = height * virtualAspect;
        }

        setDisplaySize({
          width: Math.floor(width),
          height: Math.floor(height),
        });

        eventHandler?.handleResize?.();
      };

      //* 실제 화면 사이즈 변경
      const setVirtualSizeData = (width: number, height: number) =>
        setVirtualSize({ width, height });

      //* 클릭 이벤트
      const handleClick = () => {
        // 더블클릭 대기 시간 안에 실행되면 취소됨
        clickTimeout.current = setTimeout(() => {
          if (hasDoubleClicked.current) {
            hasDoubleClicked.current = false;
            return;
          }
          setSelected(undefined);
          setTransfrom(false);
          // 클릭 판정
          eventHandler?.handleClick?.();
        }, 200); // 더블클릭 판정 대기 시간
      };

      //* 더블클릭 이벤트
      const handleDoubleClick = () => {
        hasDoubleClicked.current = true;
        if (clickTimeout.current) {
          clearTimeout(clickTimeout.current);
          clickTimeout.current = null;
        }
        // 더블클릭 판정
        eventHandler?.handleDoubleClick?.();
        setSelected(undefined);
        setTransfrom(false);
        eventHandler?.handleOnSelect?.(undefined);
      };

      //* 도형선택 이벤트
      const handleShapeClick = (
        e: KonvaEventObject<MouseEvent, Node<NodeConfig>>,
        d: DisplayEditorData
      ) => {
        setTransfrom(false);
        setSelected(d);
        eventHandler?.handleOnSelect?.(d);
      };

      //* 도형선택 및 조절 트리거
      const handleTransform = (
        e: KonvaEventObject<MouseEvent, Node<NodeConfig>>,
        d: DisplayEditorData
      ) => {
        setSelected(d);
        setTransfrom(true);
        eventHandler?.handleOnSelect?.(d);
      };

      const SNAP_THRESHOLD = 10; // 픽셀 단위

      //* 도형드래그 이벤트
      const handleShapeDragMove = (
        e: Konva.KonvaEventObject<DragEvent>,
        d: DisplayEditorData
      ) => {
        const shape = e.target;
        const newX = shape.x();
        const newY = shape.y();

        //* 도형 이동 드로우
        const { snapX, snapY } = handleShapeMove(e, d, data, SNAP_THRESHOLD);
        shape.position({ x: snapX, y: snapY });

        //* 정렬 라인 드로우
        const newDataPos = {
          ...d,
          common: { ...d.common, x: snapX, y: snapY },
        };

        const lines = checkAlignmentLines(
          newDataPos,
          data.filter((s) => s.id !== d.id),
          virtualSize.width,
          virtualSize.height,
          SNAP_THRESHOLD
        );
        setAlignmentLines(lines);

        //* 마그네틱 드로우
        const snappedPos = calculateSnapPosition(
          d,
          data,
          { x: newX, y: newY },
          scaleX,
          scaleY,
          10
        );
        shape.position(snappedPos);
      };

      //* 도형 드래그엔드 이벤트
      const handleShapeDragEnd = (
        e: KonvaEventObject<MouseEvent, Node<NodeConfig>>,
        d: DisplayEditorData
      ) => {
        const newX = Math.round(e.target.x());
        const newY = Math.round(e.target.y());
        d.common.x = newX < 0 ? 0 : newX;
        d.common.y = newY < 0 ? 0 : newY;
        eventHandler?.handleOnDragMove?.(d);
        if (setAlignmentLines) setAlignmentLines([]);
      };

      //* 도형 드래그바운드 이벤트
      const handleShapeDragBoundFunc = (
        pos: Vector2d,
        d: DisplayEditorData
      ) => {
        const maxX = displaySize.width - d.common.width * scaleX;
        const maxY = displaySize.height - d.common.height * scaleY;
        const boundedX = Math.max(0, Math.min(pos.x, maxX));
        const boundedY = Math.max(0, Math.min(pos.y, maxY));

        return { x: boundedX, y: boundedY };
      };
      //* 도형 트랜스폼엔드 이벤트
      const handleShapeTransForm = (
        e: KonvaEventObject<Event, Node<NodeConfig>>,
        d: DisplayEditorData
      ) => {
        //* 도형 크기 조절
        const node = e.target;
        const scaleX = node.scaleX();
        const scaleY = node.scaleY();

        d.common.width = Math.round(Math.max(5, node.width() * scaleX));
        d.common.height = Math.round(Math.max(5, node.height() * scaleY));

        d.common.x = Math.round(node.x());
        d.common.y = Math.round(node.y());

        node.scaleX(1);
        node.scaleY(1);
        setSelected(d);
        eventHandler?.handleOnTransform?.(d);
        setData([...data]);
      };

      //* 도형 트랜스폼엔드 자식노드 이벤트
      const handleShapeTransFormChild = (
        e: KonvaEventObject<Event, Node<NodeConfig>>,
        d: DisplayEditorData
      ) => {
        //* 도형 크기 조절
        const node = e.target;
        const scaleX = node.scaleX();
        const scaleY = node.scaleY();

        const prevWidth = d.common.width;
        const prevHeight = d.common.height;
        // 트랜스폼 된 실제 값 계산
        const newWidth = Math.round(Math.max(5, node.width() * scaleX));
        const newHeight = Math.round(Math.max(5, node.height() * scaleY));
        const newX = Math.round(node.x());
        const newY = Math.round(node.y());

        // 부모(그룹)의 정보만 갱신
        d.common.x = newX;
        d.common.y = newY;
        d.common.width = newWidth;
        d.common.height = newHeight;

        // 자식 노드 상대좌표 비율 조정
        if (d.components?.length) {
          const scaleXRatio = newWidth / prevWidth;
          const scaleYRatio = newHeight / prevHeight;

          d.components = d.components.map((child) => {
            return {
              ...child,
              common: {
                ...child.common,
                x: child.common.x * scaleXRatio,
                y: child.common.y * scaleYRatio,
                width: child.common.width * scaleXRatio,
                height: child.common.height * scaleYRatio,
              },
            };
          });
        }

        // 트랜스폼 스케일 초기화 (계속 누적되지 않게)
        node.scaleX(1);
        node.scaleY(1);

        setSelected(d);
        eventHandler?.handleOnTransform?.(d);
        setData([...data]);
      };

      //* 데이터 업데이트
      const updateData = (
        dataList: DisplayEditorData[],
        updatedItem: DisplayEditorData
      ) => {
        const items = updateDisplayEditorData(dataList, updatedItem);
        setData(items);
      };

      //* 데이터 삭제
      const onDeleteData = (
        dataList: DisplayEditorData[],
        updatedItem: DisplayEditorData
      ) => {
        const prevView = dataList.filter((f) => f.viewSubType !== "OVERLAY");
        const prevOverlay = dataList.filter((f) => f.viewSubType === "OVERLAY");
        const newView = deleteByIdRecursive(prevView, updatedItem.id);
        const newOverlay = deleteByIdRecursive(prevOverlay, updatedItem.id);
        setData([...newView, ...newOverlay]);
        setSelected(undefined);
        eventHandler?.handleOnSelect?.(undefined);
      };

      //* 정렬 함수
      const sortData = (
        t: "UP" | "DOWN",
        dataList: DisplayEditorData[],
        updatedItem: DisplayEditorData
      ) => {
        const list = sortTypeDisplayEditorData(t, dataList, updatedItem);
        setData([...list]);

        const item = searchByIdRecursive(list, updatedItem.id);
        setSelected(updatedItem);
        setSelected(item);
        eventHandler?.handleOnSelect?.(item);
      };

      //* 애니메이션 제어
      const animationRef = useRef<boolean>(false);
      const startAnimation = async (ds: DisplayEditorData[]) => {
        animationRef.current = true;
        await setContent(ds);
        animation(0, ds, animationRef);
        return true;
      };
      const pauseAnimation = () => {
        if (!animationRef.current) {
          return;
        }
        animationRef.current = false;
      };

      //* 이벤트 설정
      useEffect(() => {
        if (!containerRef.current) {
          containerRef.current = document.querySelector(`.${rootClass}`);
        }

        handleResize(); // 초기값 설정
        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
      }, []);

      //* 디스플레이 변경 시 초기값 재설정
      useEffect(() => {
        handleResize();
      }, [virtualSize]);

      //* 선택된 도형 변경 시 Transformer 노드 업데이트
      useEffect(() => {
        if (selected && transformerRef.current && selectedShapeRef.current) {
          transformerRef.current.nodes([selectedShapeRef.current]);
          transformerRef.current.getLayer()?.batchDraw();
        } else if (transformerRef.current) {
          transformerRef.current.nodes([]);
          transformerRef.current.getLayer()?.batchDraw();
        }
      }, [selected]);

      return {
        data,
        displaySize,
        virtualSize,
        pointerDisplay,
        pointerVirtual,
        transformerRef,
        selectedShapeRef,
        scaleX,
        scaleY,
        selected,
        alignmentLines,
        transform,
        setTransfrom,
        handleTransform,
        sortData,
        setAlignmentLines,
        setSelected,
        setData,
        handleMouseMove,
        setDisplaySize,
        setVirtualSize,
        handleClick,
        handleDoubleClick,
        setVirtualSizeData,
        handleShapeClick,
        handleShapeDragMove,
        handleShapeDragEnd,
        handleShapeDragBoundFunc,
        handleShapeTransForm,
        handleShapeTransFormChild,
        updateData,
        onDeleteData,
        loadImage,
        loadVideo,
        setContent,
        animation,
        startAnimation,
        pauseAnimation,
        handleVideo,
      };
    }

    //* 데이터 찾기 재귀 함수
    function searchByIdRecursive(
      dataList: DisplayEditorData[],
      targetId: string
    ): DisplayEditorData | undefined {
      for (const item of dataList) {
        if (item.id === targetId) {
          return item;
        }

        // components가 존재한다면 재귀적으로 탐색
        if (item.components) {
          const found = searchByIdRecursive(item.components, targetId);
          if (found) {
            return found;
          }
        }
      }

      // 찾지 못한 경우
      return undefined;
    }

    //* 데이터 삭제 재귀 함수
    function deleteByIdRecursive(
      dataList: DisplayEditorData[],
      targetId: string
    ): DisplayEditorData[] {
      return dataList
        .filter((item) => item.id !== targetId)
        .map((item, idx) => {
          item.common.seq = idx + 1;
          if (item.components) {
            return {
              ...item,
              components: deleteByIdRecursive(item.components, targetId),
            };
          }
          return item;
        });
    }

    //* 데이터 순서 업데이트 분기 함수
    function sortTypeDisplayEditorData(
      t: "UP" | "DOWN",
      dataList: DisplayEditorData[],
      updatedItem: DisplayEditorData
    ) {
      const prevView = dataList.filter((f) => f.viewSubType !== "OVERLAY");
      const prevOverlay = dataList.filter((f) => f.viewSubType === "OVERLAY");

      const newView = sortDisplayEditorData(t, prevView, updatedItem);
      const newOverlay = sortDisplayEditorData(t, prevOverlay, updatedItem);

      return [...newView, ...newOverlay];
    }

    //* 데이터 순서 업데이트 재귀 함수
    function sortDisplayEditorData(
      t: "UP" | "DOWN",
      dataList: DisplayEditorData[],
      updatedItem: DisplayEditorData
    ): DisplayEditorData[] {
      // 먼저 재귀 처리
      const updatedList = dataList.map((item) => {
        let newItem = { ...item };
        if (item.components && item.components.length > 0) {
          newItem.components = sortTypeDisplayEditorData(
            t,
            item.components,
            updatedItem
          );
        }
        return newItem;
      });

      // index 찾기
      const index = updatedList.findIndex((item) => item.id === updatedItem.id);
      if (index === -1) return updatedList; // 항목 없음

      // 이동 방향에 따른 대상 인덱스 계산
      const targetIndex = t !== "UP" ? index - 1 : index + 1;

      // 범위 초과 체크
      if (targetIndex < 0 || targetIndex >= updatedList.length) {
        return updatedList; // 범위를 벗어나면 변경 없음
      }

      const itemA = updatedList[index];
      const itemB = updatedList[targetIndex];

      if (!itemA?.common || !itemB?.common) return updatedList;

      // SEQ 교환
      const tempSeq = itemA.common.seq;
      itemA.common.seq = itemB.common.seq;
      itemB.common.seq = tempSeq;

      // 위치 교환
      const result = [...updatedList];
      result[index] = itemB;
      result[targetIndex] = itemA;

      // SEQ 기준으로 정렬된 배열 반환
      return result.sort((a, b) => (a.common?.seq ?? 0) - (b.common?.seq ?? 0));
    }

    //* 데이터 업데이트 재귀 함수
    function updateDisplayEditorData(
      dataList: DisplayEditorData[],
      updatedItem: DisplayEditorData
    ): DisplayEditorData[] {
      return dataList.map((item) => {
        let newItem = { ...item };

        // 1. 먼저 재귀적으로 components 내부를 업데이트
        if (item.components && item.components.length > 0) {
          newItem.components = updateDisplayEditorData(
            item.components,
            updatedItem
          );
        }

        // 2. updatedItem이 MAIN이고, 현재 아이템도 MAIN인데 id가 다르면 SUB로 바꾼다
        if (
          updatedItem.viewSubType === "MAIN" &&
          item.viewSubType === "MAIN" &&
          item.id !== updatedItem.id
        ) {
          newItem = {
            ...newItem,
            viewSubType: "SUB",
          };
        }

        // 3. id가 일치하면 updatedItem으로 교체
        if (item.id === updatedItem.id) {
          //* 숫자 문자로 인한 계산 오류를 막기위한 넘버처리
          updatedItem.common.seq = Number(updatedItem.common.seq);
          updatedItem.common.x = Number(updatedItem.common.x);
          updatedItem.common.y = Number(updatedItem.common.y);
          updatedItem.common.width = Number(updatedItem.common.width);
          updatedItem.common.height = Number(updatedItem.common.height);
          updatedItem.common.color.r = Number(updatedItem.common.color.r);
          updatedItem.common.color.g = Number(updatedItem.common.color.g);
          updatedItem.common.color.b = Number(updatedItem.common.color.b);
          updatedItem.common.color.a = Number(updatedItem.common.color.a);
          return updatedItem;
        }

        return newItem;
      });
    }

    //* 정렬라인 계산
    function checkAlignmentLines(
      current: DisplayEditorData,
      others: DisplayEditorData[],
      canvasWidth: number,
      canvasHeight: number,
      threshold: number
    ) {
      const lines: Array<{ points: number[] }> = [];
      const { x, y, width, height } = current.common;
      const centerX = x + width / 2;
      const centerY = y + height / 2;

      others.forEach(({ common }) => {
        const ox = common.x;
        const oy = common.y;
        const ow = common.width;
        const oh = common.height;
        const oCenterX = ox + ow / 2;
        const oCenterY = oy + oh / 2;

        if (Math.abs(x - ox) < threshold) {
          lines.push({ points: [ox, 0, ox, canvasHeight] });
        }
        if (Math.abs(x + width - (ox + ow)) < threshold) {
          const rightX = ox + ow;
          lines.push({ points: [rightX, 0, rightX, canvasHeight] });
        }
        if (Math.abs(centerX - oCenterX) < threshold) {
          lines.push({ points: [oCenterX, 0, oCenterX, canvasHeight] });
        }
        if (Math.abs(y - oy) < threshold) {
          lines.push({ points: [0, oy, canvasWidth, oy] });
        }
        if (Math.abs(y + height - (oy + oh)) < threshold) {
          const bottomY = oy + oh;
          lines.push({ points: [0, bottomY, canvasWidth, bottomY] });
        }
        if (Math.abs(centerY - oCenterY) < threshold) {
          lines.push({ points: [0, oCenterY, canvasWidth, oCenterY] });
        }
      });

      return lines;
    }

    //* 도형 이동 함수
    function handleShapeMove(
      e: Konva.KonvaEventObject<DragEvent>,
      d: DisplayEditorData,
      ds: DisplayEditorData[],
      SNAP_THRESHOLD: number = 10
    ) {
      const shape = e.target;
      const newX = shape.x();
      const newY = shape.y();

      const width = d.common.width;
      const height = d.common.height;

      const currentCenterX = newX + width / 2;
      const currentCenterY = newY + height / 2;

      let snapX = newX;
      let snapY = newY;

      for (const other of ds.filter((s) => s.id !== d.id)) {
        const otherCenterX = other.common.x + other.common.width / 2;
        const otherCenterY = other.common.y + other.common.height / 2;

        if (Math.abs(currentCenterX - otherCenterX) < SNAP_THRESHOLD) {
          snapX = other.common.x + (other.common.width - width) / 2;
        }

        if (Math.abs(currentCenterY - otherCenterY) < SNAP_THRESHOLD) {
          snapY = other.common.y + (other.common.height - height) / 2;
        }
      }
      return { snapX, snapY };
    }

    type Point = { x: number; y: number };

    //* 스냅 마그네틱 이벤트
    function calculateSnapPosition(
      currentItem: DisplayEditorData,
      allItems: DisplayEditorData[],
      currentPos: Point, // 드래그 중 위치
      scaleX: number,
      scaleY: number,
      SNAP_DISTANCE = 10
    ): Point {
      const width = currentItem.common.width;
      const height = currentItem.common.height;

      const currentLeft = currentPos.x * scaleX;
      const currentRight = (currentPos.x + width) * scaleX;
      const currentTop = currentPos.y * scaleY;
      const currentBottom = (currentPos.y + height) * scaleY;

      for (const item of allItems) {
        if (item.id === currentItem.id) continue;

        const otherLeft = item.common.x * scaleX;
        const otherRight = (item.common.x + item.common.width) * scaleX;
        const otherTop = item.common.y * scaleY;
        const otherBottom = (item.common.y + item.common.height) * scaleY;

        // 오른쪽 → 왼쪽 스냅
        const distanceRightToLeft = Math.abs(currentRight - otherLeft);
        if (distanceRightToLeft <= SNAP_DISTANCE) {
          const snappedX = (otherLeft - width * scaleX) / scaleX;
          return { x: snappedX, y: currentPos.y };
        }

        // 왼쪽 → 오른쪽 스냅
        const distanceLeftToRight = Math.abs(currentLeft - otherRight);
        if (distanceLeftToRight <= SNAP_DISTANCE) {
          const snappedX = otherRight / scaleX;
          return { x: snappedX, y: currentPos.y };
        }

        // 위쪽 → 아래쪽 (top to bottom)
        const distanceTopToBottom = Math.abs(currentTop - otherBottom);
        if (distanceTopToBottom <= SNAP_DISTANCE) {
          const snappedY = otherBottom / scaleY;
          return { x: currentPos.x, y: snappedY };
        }

        // 아래쪽 → 위쪽 (bottom to top)
        const distanceBottomToTop = Math.abs(currentBottom - otherTop);
        if (distanceBottomToTop <= SNAP_DISTANCE) {
          const snappedY = (otherTop - height * scaleY) / scaleY;
          return { x: currentPos.x, y: snappedY };
        }
      }

      // 스냅 조건 없으면 그대로 유지
      return { x: currentPos.x, y: currentPos.y };
    }

    //* 이미지 레이지로드
    function loadImage(src: string): Promise<HTMLImageElement> {
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.src = src;
        img.onload = () => resolve(img);
        img.onerror = reject;
      });
    }

    //* 비디오 레이지로드
    function loadVideo(src: string): Promise<HTMLVideoElement> {
      return new Promise((resolve, reject) => {
        const video = document.createElement("video");
        video.src = src;
        video.crossOrigin = "anonymous";
        video.muted = true;
        video.loop = true;
        video.playsInline = true;

        video.onloadeddata = () => resolve(video);
        video.onerror = reject;
      });
    }

    //* 콘텐츠 셋팅
    async function setContent(ds: DisplayEditorData[]) {
      for (const d of ds) {
        if (d.components && d.components.length > 0) {
          setContent(ds);
        }
        if (!d.content) {
          break;
        }
        if (d.content.type.includes("video/")) {
          //* 비디오 처리
          const element = await loadVideo(d.content.url);
          d.content.control.element = element;
          if (d.content.control.isPlay) {
            element.play();
          } else {
            element.play();
            setTimeout(() => {
              element.pause();
            }, 100);
          }
        } else {
          //* 이미지 처리
          const element = await loadImage(d.content.url);
          d.content.control.element = element;
        }
      }
    }

    //* 영상 재생을 위한 배치
    async function setBatchDraw(ds: DisplayEditorData[]) {
      ds.forEach((d) => {
        if (d.components && d.components.length > 0) {
          setBatchDraw(d.components);
        }
        d.content?.control.ref.current?.getLayer?.().batchDraw();
      });
    }

    //* 애니메이션
    function animation(
      t: number,
      ds: DisplayEditorData[],
      reqKey: RefObject<boolean>
    ) {
      if (!reqKey.current) {
        return;
      }
      setBatchDraw(ds);
      requestAnimationFrame((t) => animation(t, ds, reqKey));
    }

    //* 비디오 재생, 일시정지
    function handleVideo(t: "start" | "pause", ds: DisplayEditorData[]) {
      const play = t === "start";
      return ds.map((f) => {
        if (f.components) {
          handleVideo(t, f.components);
        }
        if (f.content) {
          const element = f.content.control.element;
          f.content.control.isPlay = play;
          play ? element?.play?.() : element?.pause?.();
        }
        return f;
      });
    }
    ```

    1-1. 레이아웃 기본 컬러 셋

         - 메인 border-red-500 #ef4444 rgb(239, 68, 68)
         - 서브뷰 border-blue-500 #3b82f6 rgb(59, 130, 246)
         - 오버레이뷰 border-purple-500 #8b5cf6 rgb(139, 92, 246)
         - 컴포넌트 border-green-500 #22c55e rgb(34, 197, 94)
         - 위젯 border-amber-500 #f59e0b rgb(245, 158, 11)
         - 위젯(오버레이) border-fuchsia-500 #d946ef rgb(217, 70, 239)

    1-2. 디스플레이 구조

         뷰그룹 > 레이아웃 > 씬(일반 > 오버레이) > 뷰(일반, 오버레이, 위젯)

- API 연동 필요함

2.  컴포넌트 [ /components ]

         - 레이아웃과 동일함(일부 제한 됨)
         - API 연동 필요함

3.  위젯 (기획서 상에는 존재하지 않음 별도 확인 필요)

## 6. 광고관리 [ /advertisement ]

1.  패키지관리 [ /contract ]

         - 단순 검색 리스트 UI
         - API 연동 필요함

2.  계약관리 [ /package ]

         - 현재 구현된 UI 이외에 추가된 UI나 기능이 생길 가능성이 높음
         - 특성상 계산이 필요한 UI (백엔드 API 내용에 따라 대처 필요)
         - 일반적이지 않은 데이터테이블 구조를 지니고 있음(기능에 따라 수정 필요)
         - API 연동 필요함

## 7. 보고서관리 [ /report ]

- UI 설계 완료후 진행 예정

## 8. 정책관리 [ /policy-management ]

1.  정책 [ /policy ]

         - API 연동 필요함

2.  카테고리 [ /category ]

         - API와 내용은 작성되어 있음
         - 단순한 페이지이나 내부 API구조에 맞춰 CRUD는 수정이 필요
         - API 연동 필요함

3.  키워드/업종 [ /keyword-industry ]

         - 단순한 페이지이나 내부 API구조에 맞춰 CRUD는 수정이 필요
         - API 연동 필요함

4.  장애 키워드 [ /problem-keyword ]

         - 단순한 페이지이나 내부 API구조에 맞춰 CRUD는 수정이 필요
         - API 연동 필요함

5.  위치 타입 [ /location-type ]

         - 단순한 페이지이나 내부 API구조에 맞춰 CRUD는 수정이 필요
         - API 연동 필요함

6.  권역 [ /region ]

         - 단순한 페이지이나 내부 API구조에 맞춰 CRUD는 수정이 필요
         - API 연동 필요함

7.  등급 [ /rating ]

         - 단순한 페이지이나 내부 API구조에 맞춰 CRUD는 수정이 필요
         - API 연동 필요함

8.  뷰그룹 [ /view-group ]

         - API 연동 필요함

## 9. 시스템관리 [ /system ]

- UI 설계 완료후 진행 예정

# Swagger

- [Swagger-addcon](http://3.39.145.23/swagger-ui/index.html#/)
