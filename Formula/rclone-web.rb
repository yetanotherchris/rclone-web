class RcloneWeb < Formula
  desc "Web frontend for rclone to manage and run jobs from your browser"
  homepage "https://github.com/yetanotherchris/rclone-web"
  version "1.4.0"

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/yetanotherchris/rclone-web/releases/download/v1.4.0/rclone-web-darwin-arm64.tar.gz"
      sha256 "9b7fb215af8f0dbc79fb383f8464f14927626568cf281bcebf36dd592f3b0227"
    else
      url "https://github.com/yetanotherchris/rclone-web/releases/download/v1.4.0/rclone-web-darwin-amd64.tar.gz"
      sha256 "c861754a48c4eee3ee976462f15bba11ce63baae8d5a157011d6c28e7b0ba7e8"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      url "https://github.com/yetanotherchris/rclone-web/releases/download/v1.4.0/rclone-web-linux-arm64.tar.gz"
      sha256 "16569875bd73e971a85b12ed9c39c160cced2ffb724308348476d974537a9223"
    else
      url "https://github.com/yetanotherchris/rclone-web/releases/download/v1.4.0/rclone-web-linux-amd64.tar.gz"
      sha256 "6924c71fa6462908f4af7cdda1583bbf4998043e23621107d29a815ce513ba18"
    end
  end

  def install
    bin.install "rclone-web-darwin-arm64" => "rclone-web" if OS.mac? && Hardware::CPU.arm?
    bin.install "rclone-web-darwin-amd64" => "rclone-web" if OS.mac? && !Hardware::CPU.arm?
    bin.install "rclone-web-linux-arm64" => "rclone-web" if OS.linux? && Hardware::CPU.arm?
    bin.install "rclone-web-linux-amd64" => "rclone-web" if OS.linux? && !Hardware::CPU.arm?
  end

  test do
    assert_match "rclone-web #{version}", shell_output("#{bin}/rclone-web --version")
  end
end