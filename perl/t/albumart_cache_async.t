use strict;
use warnings;

use Digest::SHA qw(sha256_hex);
use Future;
use HTTP::Response;
use IO::Async::Loop;
use Net::Async::HTTP::Server;
use Test::More;
use URI ();

use Sonos::AlbumArtCache;

{
    package TestAlbumArtSystem;

    sub new {
        return bless { logs => [] }, shift;
    }

    sub players {
        return bless( {}, 'TestAlbumArtPlayer' );
    }

    sub log {
        my ( $self, @message ) = @_;
        push @{ $self->{logs} }, \@message;
    }
}

{
    package TestAlbumArtPlayer;

    sub location {
        return 'http://sonos.local:1400/';
    }
}

{
    package TestAlbumArtFuture;

    sub new {
        return bless {}, shift;
    }

    sub on_done {
        $_[0]->{on_done} = $_[1];
        return $_[0];
    }

    sub on_fail {
        $_[0]->{on_fail} = $_[1];
        return $_[0];
    }

    sub fail {
        my ( $self, $error ) = @_;
        $self->{on_fail}->($error);
    }

    sub succeed {
        my ( $self, $response ) = @_;
        $self->{on_done}->($response);
    }
}

{
    package TestAlbumArtHTTPClient;

    sub new {
        return bless { requests => 0 }, shift;
    }

    sub do_request {
        my ( $self, %args ) = @_;
        $self->{requests}++;
        $self->{request_uri} = $args{uri};
        return $self->{future} = TestAlbumArtFuture->new();
    }
}

{
    package TestAlbumArtResponse;

    sub is_success {
        return 1;
    }

    sub content {
        return 'original image';
    }
}

my $system = TestAlbumArtSystem->new();
my $client = TestAlbumArtHTTPClient->new();
my $cache  = bless {
    _system     => $system,
    _album_art  => {},
    _httpclient => $client,
    _inflight   => {},
}, 'Sonos::AlbumArtCache';

local *Sonos::AlbumArtCache::save = sub { return 1 };

my $uri = '/getaa?u=album-art';
my @results;

$cache->getAsync( $uri, sub { push @results, [@_] } );
my $failed_future = $client->{future};
$cache->getAsync( $uri, sub { push @results, [@_] } );

is( $client->{requests}, 1, 'coalesces requests for an in-flight album art URI' );
is( scalar @results, 0, 'does not invoke callbacks before the request completes' );

$failed_future->fail('upstream unavailable');

is( scalar @results, 2, 'completes all waiting callbacks after a request failure' );
is( $results[0]->[0], sha256_hex($uri), 'returns the cache key to each callback' );
ok( !defined $results[0]->[2], 'reports a missing blob after a request failure' );
is_deeply( $results[0], $results[1], 'returns the same result to coalesced requests' );

my $cache_hit_called = 0;
$cache->getAsync(
    $uri,
    sub {
        $cache_hit_called++;
        is( $_[0], sha256_hex($uri), 'returns cached results without another request' );
    }
);
is( $cache_hit_called, 1, 'invokes cached result callback immediately' );
is( $client->{requests}, 1, 'does not refetch a cached URI' );

local *Sonos::AlbumArtCache::resize     = sub { return $_[1] . ' resized' };
local *Sonos::AlbumArtCache::mimeTypeOf = sub { return 'image/jpeg' };
local *Sonos::AlbumArtCache::extensionOf = sub { return 'jpg' };
local *Sonos::AlbumArtCache::cacheDir    = sub { return '/tmp' };
local *Sonos::AlbumArtCache::write_file  = sub { return 1 };

my $successful_uri = '/getaa?u=another-album-art';
my $successful_future;
my @successful_result;
$cache->getAsync( $successful_uri, sub { @successful_result = @_ } );
$successful_future = $client->{future};

is( scalar @successful_result, 0, 'does not complete a successful request before its response arrives' );
$successful_future->succeed( bless( {}, 'TestAlbumArtResponse' ) );
is( $successful_result[1], 'image/jpeg', 'returns the detected image type' );
is( $successful_result[2], 'original image resized', 'returns the processed image blob' );

subtest 'resolves album art URLs to URI objects accepted by the HTTP client' => sub {
    my $path = '/getaa?u=x-file-cifs%3a%2f%2fpi4%2fMusic%2frobbie_ii.mp3&v=240';
    my $url = 'http://sonos.local:1400' . $path;
    for my $uri ( $path, URI->new($path), URI->new('http://other-player:1400' . $path) ) {
        my $expected = "$uri" =~ m{^http:} ? "$uri" : $url;
        $cache->getAsync( $uri, sub {} );
        isa_ok( $client->{request_uri}, 'URI', 'outgoing request URI' );
        is( "" . $client->{request_uri}, $expected, 'resolves the host and preserves the encoded query' );
        $client->{future}->fail('upstream unavailable');
        delete $cache->{_album_art}->{ sha256_hex($uri) };
    }
};

subtest 'real HTTP requests complete and time out without caller-held futures' => sub {
    my $loop = IO::Async::Loop->new();
    my @requests;
    my $server = Net::Async::HTTP::Server->new(
        on_request => sub {
            my ( $server, $request ) = @_;
            push @requests, $request;
            my %query = $request->query_form;
            if ( $query{u} eq 'live-success' ) {
                my $blob = 'original image';
                $request->respond( HTTP::Response->new(
                    200, undef, [ 'Content-Length' => length($blob) ], $blob,
                ) );
            }
        },
    );
    $loop->add($server);
    my $listening = $server->listen(
        addr => {
            family   => 'inet',
            socktype => 'stream',
            ip       => '127.0.0.1',
            port     => 0,
        },
    );
    $loop->await($listening);
    $listening->get();
    my $base = 'http://127.0.0.1:' . $server->read_handle->sockport;
    my $httpclient = Net::Async::HTTP->new( timeout => 0.2 );
    $loop->add($httpclient);

    my $live_system = TestAlbumArtSystem->new();
    my $live_cache = bless {
        _system     => $live_system,
        _album_art  => {},
        _httpclient => $httpclient,
        _inflight   => {},
    }, 'Sonos::AlbumArtCache';

    for my $case ( 'live-success', 'live-timeout' ) {
        my $uri = "$base/getaa?u=$case";
        my $completed = $loop->new_future();
        my @results;
        my $callback = sub {
            push @results, [@_];
            $completed->done() if @results == 2;
        };
        $live_cache->getAsync( $uri, $callback );
        $live_cache->getAsync( $uri, $callback );
        my $guard = $loop->delay_future( after => 3 );
        $loop->await( Future->wait_any( $completed, $guard ) );
        $guard->cancel();

        ok( $completed->is_done, "$case completes both waiting callbacks" );
        is( scalar @results, 2, "$case invokes each callback exactly once" );
        if ( @results == 2 ) {
            is_deeply( $results[0], $results[1], "$case shares the result with coalesced requests" );
            is(
                $results[0]->[2],
                $case eq 'live-success' ? 'original image resized' : undef,
                "$case returns the expected image or failure",
            );
        }
        ok( !exists $live_cache->{_inflight}->{ sha256_hex($uri) }, "$case clears the in-flight request" );
    }
    is( scalar @requests, 2, 'coalesced requests cause only one upstream request per URI' );
    ok(
        scalar( grep { $_->[1] =~ /Timed out/ } @{ $live_system->{logs} } ),
        'logs the upstream timeout',
    );

    $loop->remove($httpclient);
    $loop->remove($server);
};

done_testing();
